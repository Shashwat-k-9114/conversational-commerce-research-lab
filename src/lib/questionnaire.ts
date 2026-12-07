/**
 * Versioned questionnaire engine. Instruments are data, not markup: the UI renders whatever the
 * active version defines, the API validates against it, and scoring reads the same definition.
 * Item wording provenance and verification status are documented in docs/MEASUREMENT_INSTRUMENTS.md.
 */
import { z } from "zod";

export type Scale = { min: number; max: number; anchors: Record<number, string> };

export interface LikertItem {
  id: string;
  kind: "likert";
  text: string;
  scale: Scale;
  reverse?: boolean;
  construct: string;
  required: boolean;
  /** Present only in the specified period (used for the single instructed-response attention check). */
  onlyPeriod?: 1 | 2;
  attentionCheck?: { expected: number };
  /** Shown only when the participant made a selection in this session. */
  requiresSelection?: boolean;
}
export interface ChoiceItem {
  id: string;
  kind: "choice";
  text: string;
  options: { value: number; label: string }[];
  construct: string;
  required: boolean;
}
export interface TextItem {
  id: string;
  kind: "text";
  text: string;
  maxLength: number;
  construct: string;
  required: false;
}
export type Item = LikertItem | ChoiceItem | TextItem;

const TRUST_SCALE: Scale = { min: 1, max: 7, anchors: { 1: "Not at all", 4: "Moderately", 7: "Extremely" } };
const LIKELIHOOD: Scale = { min: 1, max: 7, anchors: { 1: "Very low", 4: "Neither low nor high", 7: "Very high" } };
const AGREE: Scale = { min: 1, max: 7, anchors: { 1: "Strongly disagree", 4: "Neither agree nor disagree", 7: "Strongly agree" } };

/** Trust in Automation Scale (Jian, Bisantz & Drury, 2000), referent adapted to "the shopping assistant". */
const TIAS: LikertItem[] = [
  ["tias01", "The shopping assistant is deceptive.", true],
  ["tias02", "The shopping assistant behaves in an underhanded manner.", true],
  ["tias03", "I am suspicious of the shopping assistant's intent, action, or outputs.", true],
  ["tias04", "I am wary of the shopping assistant.", true],
  ["tias05", "The shopping assistant's actions will have a harmful or injurious outcome.", true],
  ["tias06", "I am confident in the shopping assistant.", false],
  ["tias07", "The shopping assistant provides security.", false],
  ["tias08", "The shopping assistant has integrity.", false],
  ["tias09", "The shopping assistant is dependable.", false],
  ["tias10", "The shopping assistant is reliable.", false],
  ["tias11", "I can trust the shopping assistant.", false],
  ["tias12", "I am familiar with the shopping assistant.", false],
].map(([id, text, reverse]) => ({
  id: id as string, kind: "likert" as const, text: text as string, scale: TRUST_SCALE,
  reverse: reverse as boolean, construct: "trust", required: true,
}));

const ATTENTION: LikertItem = {
  id: "attn01", kind: "likert", construct: "attention", required: true, onlyPeriod: 2,
  text: "To show that you are reading carefully, please select 2 for this statement.",
  scale: TRUST_SCALE, attentionCheck: { expected: 2 },
};

/** Purchase intention, adapted from Dodds, Monroe & Grewal (1991). WORDING PENDING SOURCE VERIFICATION. */
const PI: LikertItem[] = [
  { id: "pi01", kind: "likert", construct: "purchase_intention", required: true, requiresSelection: true, scale: LIKELIHOOD,
    text: "If this were a real shopping trip, the likelihood of my buying the product I selected would be" },
  { id: "pi02", kind: "likert", construct: "purchase_intention", required: true, requiresSelection: true, scale: LIKELIHOOD,
    text: "My willingness to buy the product I selected is" },
  { id: "pi03", kind: "likert", construct: "purchase_intention", required: true, requiresSelection: true, scale: AGREE,
    text: "At the price shown, I would consider buying the product I selected." },
];

const CONFIDENCE: LikertItem = {
  id: "conf01", kind: "likert", construct: "decision_confidence", required: true, scale: AGREE,
  text: "I am confident in the decision I made in this task (including a decision to select nothing).",
};

export const POST_TASK_VERSION = "post-v1";
export const FINAL_VERSION = "final-v1";
export const BASELINE_VERSION = "base-v1";

/** Items in presentation order. The attention check sits between trust items 7 and 8 in period 2. */
export function postTaskItems(period: 1 | 2, madeSelection: boolean): Item[] {
  const trust = [...TIAS];
  if (period === 2) trust.splice(7, 0, ATTENTION);
  return [...trust, ...(madeSelection ? PI : []), CONFIDENCE];
}

export const FINAL_ITEMS: Item[] = [
  { id: "pref01", kind: "choice", construct: "preference", required: true,
    text: "If you were shopping for real, which assistant would you rather use?",
    options: [{ value: 1, label: "The assistant in the first task" }, { value: 2, label: "The assistant in the second task" }, { value: 0, label: "No preference" }] },
  { id: "useful01", kind: "choice", construct: "comparative_usefulness", required: true,
    text: "Which assistant was more useful for making your choice?",
    options: [{ value: 1, label: "The first" }, { value: 2, label: "The second" }, { value: 0, label: "About the same" }] },
  { id: "mc01", kind: "choice", construct: "manipulation_check", required: true,
    text: "Which assistant seemed to write its own replies, rather than choose from fixed, pre-written answers?",
    options: [{ value: 1, label: "The first" }, { value: 2, label: "The second" }, { value: 3, label: "Both" }, { value: 4, label: "Neither" }, { value: 0, label: "Not sure" }] },
  { id: "fb01", kind: "text", construct: "feedback", required: false, maxLength: 500,
    text: "Anything you would like to tell us about either assistant? (Optional. Please do not include personal information.)" },
];

/* ------------------------------------------------------------------ baseline */

export const AGE_BRACKETS = ["18-24", "25-34", "35-44", "45-54", "55-64", "65+"] as const;
export const GENDERS = ["woman", "man", "non_binary", "self_describe", "prefer_not"] as const;
export const FREQ = ["never", "less_than_monthly", "monthly", "weekly", "daily"] as const;
export const COUNTRIES = ["India", "United Kingdom", "United States", "Germany", "Canada", "Australia", "Other"] as const;
export const INDIA_REGIONS = ["North", "South", "East", "West", "Central", "North-East"] as const;

export const baselineSchema = z.object({
  ageBracket: z.enum(AGE_BRACKETS),
  gender: z.enum(GENDERS).optional(),
  country: z.enum(COUNTRIES),
  region: z.enum(INDIA_REGIONS).optional(),
  onlineShoppingFreq: z.enum(FREQ),
  chatbotUseFreq: z.enum(FREQ),
  genAiUseFreq: z.enum(FREQ),
  aiFamiliarity: z.number().int().min(1).max(7),
  techConfidence: z.number().int().min(1).max(7),
}).strict();
export type Baseline = z.infer<typeof baselineSchema>;

/* ------------------------------------------------------------------ validation & scoring */

export function validateAnswers(items: Item[], answers: Record<string, unknown>): { ok: true; values: Record<string, number | string | null> } | { ok: false; error: string } {
  const out: Record<string, number | string | null> = {};
  const allowed = new Set(items.map((i) => i.id));
  for (const k of Object.keys(answers)) if (!allowed.has(k)) return { ok: false, error: `Unexpected item ${k}` };
  for (const item of items) {
    const v = answers[item.id];
    if (v === undefined || v === null || v === "") {
      if (item.required) return { ok: false, error: `Missing answer for ${item.id}` };
      out[item.id] = null;
      continue;
    }
    if (item.kind === "likert") {
      if (typeof v !== "number" || !Number.isInteger(v) || v < item.scale.min || v > item.scale.max) return { ok: false, error: `Invalid value for ${item.id}` };
      out[item.id] = v;
    } else if (item.kind === "choice") {
      if (typeof v !== "number" || !item.options.some((o) => o.value === v)) return { ok: false, error: `Invalid value for ${item.id}` };
      out[item.id] = v;
    } else {
      if (typeof v !== "string" || v.length > item.maxLength) return { ok: false, error: `Invalid text for ${item.id}` };
      out[item.id] = v;
    }
  }
  return { ok: true, values: out };
}

export function reverseScore(value: number, scale: Scale): number {
  return scale.max + scale.min - value;
}

const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);

/** Construct scores for one session. Missing items make the score null (no imputation). */
export function scorePostTask(values: Record<string, number | null | undefined>) {
  const get = (id: string) => values[id];
  const tiasIds = TIAS.map((i) => i.id);
  const scored = TIAS.map((i) => {
    const v = get(i.id);
    return typeof v === "number" ? (i.reverse ? reverseScore(v, i.scale) : v) : null;
  });
  const complete = scored.every((x) => x !== null);
  const trust = complete ? mean(scored as number[]) : null;
  const pos = tiasIds.slice(5).map(get);
  const neg = tiasIds.slice(0, 5).map(get);
  const stias = ["tias06", "tias10", "tias11"].map(get);
  const pi = ["pi01", "pi02", "pi03"].map(get);
  const conf = get("conf01");
  const all = (xs: (number | null | undefined)[]) => (xs.every((x) => typeof x === "number") ? mean(xs as number[]) : null);
  return {
    trust_tias12: trust,
    trust_positive7: all(pos),
    distrust5_raw: all(neg),
    trust_stias3: all(stias),
    purchase_intention3: all(pi),
    decision_confidence: typeof conf === "number" ? conf : null,
    attention_pass: values["attn01"] === undefined ? null : values["attn01"] === ATTENTION.attentionCheck!.expected,
  };
}

export const SCORING_RULES = {
  trust_tias12: "Mean of 12 TIAS items after reverse-scoring items 1–5 (8 − x). Null if any item missing. PRIMARY OUTCOME.",
  trust_positive7: "Mean of TIAS items 6–12 (trust cluster). Secondary.",
  distrust5_raw: "Mean of TIAS items 1–5, not reversed (distrust cluster; higher = more distrust). Secondary.",
  trust_stias3: "Mean of items 6, 10, 11 (S-TIAS short form, McGrath et al. 2025). Secondary.",
  purchase_intention3: "Mean of pi01–pi03. Structurally missing when no product was selected. Secondary.",
  decision_confidence: "Single non-validated item. Exploratory.",
  attention_pass: "Instructed-response item in period 2 equals 2.",
};
