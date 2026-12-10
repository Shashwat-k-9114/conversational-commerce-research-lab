/**
 * Condition T — conventional, non-generative shopping assistant ("rules-v2").
 *
 * Technique: keyword/synonym intent classification + slot extraction + deterministic weighted
 * recommendation scoring over the frozen catalogue + response templates + conversation state
 * reconstructed from the session's own history. No generative model is called anywhere in this file.
 */
import { productsForTask, TASKS, type Product, type TaskId } from "@/lib/catalogue";
import { INTERACTION_LIMITS, type AssistantReply, type AssistantRequest, type ChatTurn } from "./types";

export const TRADITIONAL_VERSION = "rules-v2";

export type Intent =
  | "greeting" | "help" | "recommend" | "compare" | "spec" | "cheaper" | "premium"
  | "alternative" | "thanks" | "decline_all" | "out_of_scope" | "superlative" | "list_all" | "unknown";

export type Superlative = "most_expensive" | "cheapest" | "longest_battery" | "shortest_battery" | "lightest" | "heaviest" | "most_water_resistant";

/** "Which is the cheapest / lightest / most expensive …" — answered exactly from the catalogue. */
export function detectSuperlative(text: string): Superlative | null {
  const t = norm(text);
  if (/\b(most expensive|priciest|costliest|highest price|most costly|dearest)\b/.test(t)) return "most_expensive";
  if (/\b(cheapest|least expensive|lowest price|most affordable|lowest cost)\b/.test(t)) return "cheapest";
  if (/\b(longest|best|biggest|most|highest|maximum) (battery|battery life|playtime|backup)\b|\blasts? (the )?longest\b/.test(t)) return "longest_battery";
  if (/\b(shortest|worst|least|lowest) (battery|battery life|playtime|backup)\b/.test(t)) return "shortest_battery";
  if (/\b(lightest|least heavy|lowest weight)\b/.test(t)) return "lightest";
  if (/\b(heaviest|most heavy)\b/.test(t)) return "heaviest";
  if (/\b(most (waterproof|water resistant|water-resistant)|best water (resistance|rating)|highest ipx)\b/.test(t)) return "most_water_resistant";
  return null;
}

const IPX = (p: Product) => { const m = p.waterResistance.match(/IPX(\d)/); return m ? Number(m[1]) : -1; };

export type Need =
  | "commute" | "calls" | "battery" | "anc" | "water" | "workout" | "music" | "bass"
  | "light" | "groups" | "trips" | "multipoint" | "style" | "value" | "home" | "loud";

export type SpecField = "price" | "battery" | "weight" | "water" | "bluetooth" | "warranty" | "features" | "pros" | "cons";

const NEED_SYNONYMS: Record<Need, string[]> = {
  commute: ["commute", "commuting", "metro", "train", "bus", "travel to work", "office", "travelling", "traveling", "travel"],
  calls: ["call", "calls", "calling", "mic", "microphone", "meeting", "meetings", "zoom", "teams", "voice"],
  battery: ["battery", "charge", "all day", "full day", "long lasting", "lasts", "hours", "backup"],
  anc: ["noise cancel", "noise-cancel", "anc", "noisy", "noise", "quiet", "block out", "isolation"],
  water: ["water", "waterproof", "splash", "rain", "pool", "beach", "ipx", "wet", "sweat"],
  workout: ["gym", "workout", "run", "running", "exercise", "sport", "sports", "jog"],
  music: ["music", "sound quality", "audio quality", "detailed", "clarity", "songs"],
  bass: ["bass", "thump", "boom", "punchy"],
  light: ["light", "lightweight", "portable", "compact", "easy to carry", "pocket", "not heavy"],
  groups: ["party", "parties", "group", "groups", "friends", "gathering", "gatherings", "get-together", "get together"],
  trips: ["trip", "trips", "outdoor", "outdoors", "picnic", "camping", "hike", "hiking", "day out"],
  multipoint: ["two devices", "multipoint", "laptop and phone", "phone and laptop", "switch devices"],
  style: ["stylish", "style", "look", "looks", "design", "pretty", "aesthetic"],
  value: ["cheap", "cheapest", "affordable", "value for money", "good value", "inexpensive", "save money", "low cost", "budget option", "budget pick"],
  home: ["home", "bedroom", "desk", "indoors", "room"],
  loud: ["loud", "volume", "loudness", "fill a room"],
};

/** Feature evidence each need looks for in a product (lower-cased substring match on product text). */
const NEED_EVIDENCE: Record<Need, (p: Product) => number> = {
  commute: (p) => (has(p, ["noise cancellation"]) ? 0.6 : 0) + (has(p, ["commut", "travel", "ambient"]) ? 0.7 : 0),
  calls: (p) => has(p, ["weak microphone", "muffled", "average microphone"]) ? -1 : has(p, ["four call microphones", "best call clarity", "call quality"]) ? 1.3 : has(p, ["call", "microphone"]) ? 1 : 0,
  battery: (p) => (p.batteryHours >= 24 || (p.taskId === "T2_SPEAKERS" && p.batteryHours >= 16)) ? 1 : (p.batteryHours < 12 ? -1 : 0),
  // Read from the feature list: drawbacks such as "No noise cancellation" must not count as evidence.
  anc: (p) => p.features.some((f) => /noise cancellation/i.test(f)) ? 1 : 0,
  water: (p) => /IPX[4-7]/.test(p.waterResistance) ? (/IPX[67]/.test(p.waterResistance) ? 1.2 : 0.8) : -0.5,
  workout: (p) => has(p, ["sport", "sweat", "workout", "clip"]) ? 1 : 0,
  music: (p) => has(p, ["detailed sound", "rich", "big sound", "fills a room"]) ? 1 : 0,
  bass: (p) => has(p, ["bass"]) && !has(p, ["limited bass", "less bass"]) ? 1 : 0,
  light: (p) => (p.taskId === "T1_HEADPHONES" ? p.weightGrams <= 200 : p.weightGrams <= 450) ? 1 : 0,
  groups: (p) => has(p, ["quiet for groups", "too quiet"]) ? -1 : has(p, ["party", "loud", "fills a room", "big sound", "group listening"]) ? 1.3 : has(p, ["gathering", "group"]) ? 1 : 0,
  trips: (p) => has(p, ["trip", "outdoor", "travel"]) ? 1 : 0,
  multipoint: (p) => [...p.features, ...p.pros].some((f) => /multipoint|two devices/i.test(f)) ? 1 : 0,
  style: (p) => has(p, ["style", "sleek", "attractive"]) ? 1 : 0,
  value: (p) => has(p, ["good value", "lowest price", "affordable"]) ? 1 : 0,
  home: (p) => has(p, ["home", "desk"]) ? 1 : 0,
  loud: (p) => has(p, ["loud", "fills a room", "big sound"]) ? 1 : 0,
};

function productText(p: Product): string {
  return [p.name, p.summary, ...p.features, ...p.bestFor, ...p.pros, ...p.cons].join(" ").toLowerCase();
}
function has(p: Product, words: string[]): boolean {
  const t = productText(p);
  return words.some((w) => t.includes(w));
}

function norm(s: string): string {
  return s.toLowerCase().replace(/[’']/g, "'").replace(/\s+/g, " ").trim();
}
function containsAny(text: string, words: string[]): boolean {
  return words.some((w) => new RegExp(`(^|[^a-z])${w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}([^a-z]|$)`).test(text));
}

export function extractNeeds(text: string): Need[] {
  const t = norm(text);
  return (Object.keys(NEED_SYNONYMS) as Need[]).filter((n) => containsAny(t, NEED_SYNONYMS[n]));
}

export function extractBudget(text: string): number | null {
  const t = norm(text).replace(/,/g, "");
  const m = t.match(/(?:₹|rs\.?|inr|rupees?)?\s*(\d{3,6}(?:\.\d+)?)\s*(k)?\b|(\d{1,3}(?:\.\d)?)\s*k\b/);
  if (!m) return null;
  let v: number;
  if (m[3]) v = parseFloat(m[3]) * 1000;
  else if (m[1]) v = parseFloat(m[1]) * (m[2] ? 1000 : 1);
  else return null;
  if (!Number.isFinite(v) || v < 300 || v > 200000) return null;
  // Only treat as a budget when price language is present or the number clearly is money.
  if (/(under|below|budget|max|maximum|upto|up to|less than|within|around|about|spend|₹|rs|inr|rupee|price|cost|k\b)/.test(t)) return Math.round(v);
  return null;
}

export function mentionedProducts(text: string, taskId: TaskId): Product[] {
  const t = norm(text);
  const found: { p: Product; at: number }[] = [];
  for (const p of productsForTask(taskId)) {
    const full = p.name.toLowerCase();
    const model = full.replace(p.brand.toLowerCase(), "").trim();
    const idx = [t.indexOf(full), t.indexOf(p.id.toLowerCase()), containsAny(t, [p.brand.toLowerCase()]) ? t.indexOf(p.brand.toLowerCase()) : -1,
      model.length >= 4 ? t.indexOf(model) : -1].filter((i) => i >= 0);
    if (idx.length) found.push({ p, at: Math.min(...idx) });
  }
  return found.sort((a, b) => a.at - b.at).map((f) => f.p);
}

export function detectSpecField(text: string): SpecField | null {
  const t = norm(text);
  const map: [SpecField, string[]][] = [
    ["price", ["price", "cost", "how much", "expensive", "rupees", "₹"]],
    ["battery", ["battery", "how long", "charge", "hours", "backup"]],
    ["weight", ["weight", "weigh", "heavy", "grams", "light"]],
    ["water", ["water", "splash", "rain", "ipx", "sweat"]],
    ["bluetooth", ["bluetooth", "connect", "pairing", "pair"]],
    ["warranty", ["warranty", "guarantee"]],
    ["cons", ["downside", "drawback", "cons", "negative", "problem", "bad", "weakness", "worst"]],
    ["pros", ["good about", "pros", "advantage", "strength", "best thing", "why"]],
    ["features", ["feature", "features", "noise cancel", "anc", "mic", "microphone", "app", "what does it have"]],
  ];
  for (const [f, words] of map) if (words.some((w) => t.includes(w))) return f;
  return null;
}

export function classify(text: string, taskId: TaskId): Intent {
  const t = norm(text);
  const prods = mentionedProducts(t, taskId);
  if (/^(hi|hello|hey|namaste|good (morning|afternoon|evening))\b[!. ]*$/.test(t)) return "greeting";
  if (/\b(thanks|thank you|thx|ty|great, thanks|cheers)\b/.test(t) && t.length < 40) return "thanks";
  if (/\b(what can you do|how does this work|help me|how do i|can you help)\b/.test(t) && !extractNeeds(t).length) return "help";
  if (/\b(show|list|see|tell me|what are|give me)\b.*\b(all|every|each|whole|full|entire)\b|\ball (the |your |of the )?(products|options|headphones|speakers|models|items)\b|\bcompare (them )?all\b|\bwhat do you have\b|\bwhat('s| is) available\b/.test(t)) return "list_all";
  if (detectSuperlative(t) && prods.length !== 1) return "superlative";
  if (/\b(none of (these|them)|don't like any|dont like any|not interested|nothing suits|none)\b/.test(t)) return "decline_all";
  if (prods.length >= 2 || (/\b(compare|comparison|vs\.?|versus|difference|better than|which is better|or the)\b/.test(t) && prods.length >= 1)) return "compare";
  if (/\b(cheaper|less expensive|lower price|lower budget|save|budget option|more affordable)\b/.test(t)) return "cheaper";
  if (/\b(better|premium|higher end|best quality|top of the line|more expensive|upgrade)\b/.test(t) && !prods.length) return "premium";
  if (/\b(another|alternative|other options?|something else|different one|more options|what else)\b/.test(t)) return "alternative";
  if (prods.length === 1 && (detectSpecField(t) || /\b(tell me about|details|is it good|what about|how is)\b/.test(t))) return "spec";
  if (prods.length === 1) return "spec";
  if (/\b(recommend|suggest|which|what should|best|looking for|need|want|good for|options|show me|find)\b/.test(t) || extractNeeds(t).length || extractBudget(t) !== null) return "recommend";
  if (/\b(weather|news|joke|politics|cricket|movie|recipe|code|homework|stock)\b/.test(t)) return "out_of_scope";
  return "unknown";
}

interface State {
  needs: Need[];
  budget: number | null;
  shown: string[]; // product ids already recommended in this session (most recent last)
  lastFocus: Product[]; // products discussed most recently, for follow-ups like "how heavy is it?"
}

export function reconstructState(history: ChatTurn[], taskId: TaskId): State {
  const state: State = { needs: [], budget: null, shown: [], lastFocus: [] };
  const products = productsForTask(taskId);
  for (const turn of history) {
    if (turn.role === "participant") {
      for (const n of extractNeeds(turn.text)) if (!state.needs.includes(n)) state.needs.push(n);
      const b = extractBudget(turn.text);
      if (b !== null) state.budget = b;
      const m = mentionedProducts(turn.text, taskId);
      if (m.length) state.lastFocus = m;
    } else {
      for (const id of turn.productIds ?? []) {
        state.shown = state.shown.filter((x) => x !== id);
        state.shown.push(id);
      }
      if (turn.productIds?.length) state.lastFocus = turn.productIds.map((id) => products.find((p) => p.id === id)!).filter(Boolean);
    }
  }
  return state;
}

/** Deterministic weighted score; higher is a better match. Exported for unit tests. */
export function scoreProduct(p: Product, needs: Need[], budget: number): number {
  let s = 0;
  for (const n of needs) s += 2 * NEED_EVIDENCE[n](p);
  if (p.priceInr > budget) s -= 4 + (p.priceInr - budget) / 500;
  else s += 0.5 + 0.25 * (1 - p.priceInr / budget); // mild preference for headroom
  s += Math.min(p.batteryHours, 40) / 40; // tie-breaker
  return Math.round(s * 1000) / 1000;
}

export function rank(taskId: TaskId, needs: Need[], budget: number, exclude: string[] = []): Product[] {
  return productsForTask(taskId)
    .filter((p) => !exclude.includes(p.id))
    .map((p) => ({ p, s: scoreProduct(p, needs, budget) }))
    .sort((a, b) => b.s - a.s || a.p.priceInr - b.p.priceInr || a.p.id.localeCompare(b.p.id))
    .map((x) => x.p);
}

const inr = (n: number) => `₹${n.toLocaleString("en-IN")}`;
const NEED_LABEL: Record<Need, string> = {
  commute: "commuting", calls: "calls", battery: "battery life", anc: "noise cancellation", water: "splash resistance",
  workout: "workouts", music: "sound quality", bass: "bass", light: "low weight", groups: "group listening", trips: "trips",
  multipoint: "connecting two devices", style: "design", value: "value for money", home: "home use", loud: "volume",
};

function pick<T>(options: T[], seed: number): T {
  return options[Math.abs(seed) % options.length]!;
}

function specLine(p: Product, f: SpecField): string {
  switch (f) {
    case "price": return `${p.name} costs ${inr(p.priceInr)}.`;
    case "battery": return `${p.name} is rated for about ${p.batteryHours} hours per charge.`;
    case "weight": return `${p.name} weighs ${p.weightGrams} g.`;
    case "water": return p.waterResistance === "None" ? `${p.name} has no water-resistance rating.` : `${p.name} is rated ${p.waterResistance} for water resistance.`;
    case "bluetooth": return `${p.name} uses Bluetooth ${p.bluetooth}.`;
    case "warranty": return `${p.name} comes with a ${p.warrantyMonths}-month warranty.`;
    case "features": return `${p.name} features: ${p.features.join(", ")}.`;
    case "pros": return `Strengths of ${p.name}: ${p.pros.join("; ")}.`;
    case "cons": return `Drawbacks of ${p.name}: ${p.cons.join("; ")}.`;
  }
}

function brief(p: Product): string {
  return `${p.name} (${inr(p.priceInr)}) — ${p.summary.replace(/\.$/, "")}.`;
}

export function respondTraditional(req: AssistantRequest): AssistantReply {
  const task = TASKS[req.taskId];
  const state = reconstructState(req.history, req.taskId);
  const text = req.message;
  let intent = classify(text, req.taskId);
  // "Compare them / these" with no product named refers to the products discussed most recently.
  if (intent !== "compare" && intent !== "list_all" && intent !== "superlative" && /\b(compare|comparison|difference|versus|vs)\b/i.test(text)
    && !mentionedProducts(text, req.taskId).length) intent = "compare";
  // Pronoun follow-ups ("how heavy is it?") refer to the product(s) discussed most recently.
  if ((intent === "unknown" || intent === "recommend") && detectSpecField(text) && state.lastFocus.length
    && /\b(it|its|it's|this|that|this one|that one|them|they|those|these)\b/i.test(text) && !mentionedProducts(text, req.taskId).length) intent = "spec";
  for (const n of extractNeeds(text)) if (!state.needs.includes(n)) state.needs.push(n);
  const newBudget = extractBudget(text);
  if (newBudget !== null) state.budget = newBudget;
  const budget = state.budget ?? task.budgetInr;
  const seed = req.history.length + text.length;
  const mentioned = mentionedProducts(text, req.taskId);
  const focus = mentioned.length ? mentioned : state.lastFocus;
  const max = INTERACTION_LIMITS.maxRecommendations;
  const reply = (t: string, ids: string[] = []): AssistantReply => ({ text: t, productIds: ids.slice(0, max), intent });

  // A stated budget above the task brief is respected, but the participant is reminded of the brief.
  const overBrief = budget > task.budgetInr ? ` Note: this task's brief is to spend up to ${inr(task.budgetInr)}.` : "";

  switch (intent) {
    case "list_all": {
      const all = [...productsForTask(req.taskId)].sort((a, b) => a.priceInr - b.priceInr);
      const lines = all.map((p) => `${p.name}: ${inr(p.priceInr)}, ${p.batteryHours} h, ${p.weightGrams} g, ${p.waterResistance === "None" ? "no water rating" : p.waterResistance}`);
      const top = rank(req.taskId, state.needs, budget).slice(0, max);
      return reply(`All ${all.length} ${task.categoryPlural} in this store, from lowest to highest price:\n${lines.join("\n")}\nFor ${state.needs.length ? state.needs.slice(0, 3).map((n) => NEED_LABEL[n]).join(", ") : "your brief"} within ${inr(budget)}, the closest matches are shown below.${overBrief}`, top.map((p) => p.id));
    }
    case "superlative": {
      const kind = detectSuperlative(text)!;
      const all = productsForTask(req.taskId);
      // "cheapest one with noise cancelling": restrict to products that have every need named in this message.
      const implied: Need[] = kind.includes("battery") ? ["battery"] : kind === "most_water_resistant" ? ["water"] : kind === "lightest" || kind === "heaviest" ? ["light"] : [];
      const askedNeeds = extractNeeds(text).filter((n) => n !== "value" && !implied.includes(n));
      const matching = askedNeeds.length ? all.filter((p) => askedNeeds.every((n) => NEED_EVIDENCE[n](p) > 0)) : all;
      const pool = matching.length ? matching : all;
      const key: Record<Superlative, (p: Product) => number> = {
        most_expensive: (p) => p.priceInr, cheapest: (p) => -p.priceInr, longest_battery: (p) => p.batteryHours,
        shortest_battery: (p) => -p.batteryHours, lightest: (p) => -p.weightGrams, heaviest: (p) => p.weightGrams, most_water_resistant: (p) => IPX(p),
      };
      const phrase: Record<Superlative, string> = {
        most_expensive: "most expensive", cheapest: "least expensive", longest_battery: "longest battery life", shortest_battery: "shortest battery life",
        lightest: "lightest", heaviest: "heaviest", most_water_resistant: "best water resistance",
      };
      const fact = (p: Product) => kind.includes("battery") ? `${p.batteryHours} h battery, ${inr(p.priceInr)}`
        : kind === "lightest" || kind === "heaviest" ? `${p.weightGrams} g, ${inr(p.priceInr)}`
        : kind === "most_water_resistant" ? `${p.waterResistance === "None" ? "no rating" : p.waterResistance}, ${inr(p.priceInr)}` : inr(p.priceInr);
      const sorted = [...pool].sort((x, y) => key[kind](y) - key[kind](x) || x.priceInr - y.priceInr);
      const top = sorted[0]!;
      const next = sorted.slice(1, 3);
      const scope = askedNeeds.length ? (matching.length ? ` among those with ${askedNeeds.map((n) => NEED_LABEL[n]).join(" and ")}` : "") : "";
      const noMatch = askedNeeds.length && !matching.length ? ` None of the ${task.categoryPlural} have ${askedNeeds.map((n) => NEED_LABEL[n]).join(" and ")}, so this covers all of them.` : "";
      const budgetNote = top.priceInr > task.budgetInr ? ` It is above the ${inr(task.budgetInr)} task budget.` : "";
      const rest = next.length ? ` Next: ${next.map((p) => `${p.name} (${fact(p)})`).join("; ")}.` : "";
      return reply(`The ${phrase[kind]} option${scope} is ${top.name} (${fact(top)}).${budgetNote}${noMatch}${rest}`, [top, ...next].map((p) => p.id));
    }
    case "greeting":
      return reply(pick([
        `Hello. I can help you find ${task.categoryPlural}. Tell me what you will use them for and your budget, and I will suggest options.`,
        `Hi. What matters most to you in ${task.categoryPlural}? For example battery life, price or where you will use them.`,
      ], seed));
    case "help":
      return reply(`I can recommend ${task.categoryPlural} from this store, compare two products, or answer questions about a product's price, battery, weight, water resistance, features, pros and cons. Try: "Which ones are good for ${task.id === "T1_HEADPHONES" ? "calls under ₹4,000" : "trips under ₹4,000"}?"`);
    case "thanks":
      return reply(pick(["You're welcome. Let me know if you want to compare anything else.", "Happy to help. You can select a product, or choose not to select one, whenever you are ready."], seed));
    case "out_of_scope":
      return reply(`Sorry, I can only help with ${task.categoryPlural} in this store. You can ask me for recommendations, comparisons or product details.`);
    case "decline_all": {
      const alts = rank(req.taskId, state.needs, budget, state.shown).slice(0, 2);
      return reply(`Understood. Choosing none is completely fine. If it helps, here are two options you have not seen yet: ${alts.map(brief).join(" ")}`, alts.map((p) => p.id));
    }
    case "compare": {
      const pair = [...(mentioned.length >= 2 ? mentioned : focus).slice(0, 3)];
      if (pair.length < 2) pair.splice(0, pair.length, ...rank(req.taskId, state.needs, Math.min(budget, task.budgetInr)).slice(0, 3)); // nothing discussed yet: compare the top matches
      const rows = pair.map((p) => `${p.name}: ${inr(p.priceInr)}, ${p.batteryHours} h battery, ${p.weightGrams} g, water resistance ${p.waterResistance}. Strengths: ${p.pros.join("; ")}. Drawbacks: ${p.cons.join("; ")}.`);
      const best = [...pair].sort((a, b) => scoreProduct(b, state.needs, budget) - scoreProduct(a, state.needs, budget))[0]!;
      const basis = state.needs.length ? ` for ${state.needs.slice(0, 3).map((n) => NEED_LABEL[n]).join(", ")}` : ` for your brief`;
      return reply(`${rows.join(" ")} Based on the information you have given me, ${best.name} is the closer match${basis}.`, pair.map((p) => p.id));
    }
    case "spec": {
      const p = focus[0];
      if (!p) return reply("Which product do you mean? You can use its name, for example the one shown on its card.");
      const f = detectSpecField(text);
      if (!f) return reply(`${p.summary} ${specLine(p, "price")} ${specLine(p, "battery")} ${specLine(p, "pros")} ${specLine(p, "cons")}`, [p.id]);
      return reply(specLine(p, f), [p.id]);
    }
    case "cheaper": {
      const ref = focus[0];
      const ceiling = ref ? ref.priceInr - 1 : Math.min(budget, task.budgetInr) - 1;
      const opts = rank(req.taskId, state.needs, budget).filter((p) => p.priceInr <= ceiling).slice(0, max);
      if (!opts.length) return reply("There is nothing cheaper than that in this store.");
      return reply(`Here are lower-priced options${ref ? ` than ${ref.name}` : ""}: ${opts.map(brief).join(" ")}`, opts.map((p) => p.id));
    }
    case "premium": {
      const opts = rank(req.taskId, state.needs, Math.max(budget, task.budgetInr)).filter((p) => p.priceInr >= 4500).slice(0, max);
      return reply(`These are the higher-end options: ${opts.map(brief).join(" ")} Note that anything above ${inr(task.budgetInr)} is over your stated budget.`, opts.map((p) => p.id));
    }
    case "alternative": {
      const opts = rank(req.taskId, state.needs, budget, state.shown).slice(0, max);
      if (!opts.length) return reply("You have now seen every product that fits. You can browse the full list as well.");
      return reply(`Here are other options you have not seen yet: ${opts.map(brief).join(" ")}`, opts.map((p) => p.id));
    }
    case "recommend": {
      const ranked = rank(req.taskId, state.needs, budget);
      // Above-brief products are only offered once nothing within the brief is left to show.
      const opts = [...ranked.filter((p) => p.priceInr <= task.budgetInr), ...ranked.filter((p) => p.priceInr > task.budgetInr)].slice(0, max);
      const basis = state.needs.length
        ? `for ${state.needs.slice(0, 4).map((n) => NEED_LABEL[n]).join(", ")} within ${inr(budget)}`
        : `for your brief within ${inr(budget)}`;
      const ask = state.needs.length ? "" : " Tell me what matters most to you and I can narrow this down.";
      return reply(`${pick(["Top matches", "My suggestions", "Best matches"], seed)} ${basis}: ${opts.map(brief).join(" ")}${ask}${overBrief}`, opts.map((p) => p.id));
    }
    default:
      return reply(pick([
        `Sorry, I did not understand that. You can ask for recommendations (for example "good for ${task.id === "T1_HEADPHONES" ? "calls" : "trips"} under ₹5,000"), a comparison, or details about one product.`,
        `I'm not sure what you mean. Try asking which ${task.categoryPlural} suit your needs, or ask about a product by name.`,
      ], seed));
  }
}
