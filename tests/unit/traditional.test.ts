import { describe, expect, it } from "vitest";
import { classify, extractBudget, extractNeeds, respondTraditional, rank, mentionedProducts } from "@/lib/assistants/traditional";
import { productsForTask, findProduct } from "@/lib/catalogue";
const fit = (id: string) => findProduct(id)!.fit;
const meanFit = (ids: string[]) => ids.reduce((a, id) => a + fit(id), 0) / ids.length;

const H = "T1_HEADPHONES" as const;
const S = "T2_SPEAKERS" as const;
const ask = (taskId: typeof H | typeof S, message: string, history = [] as { role: "participant" | "assistant"; text: string; productIds?: string[] }[]) =>
  respondTraditional({ taskId, history, message });

describe("slot extraction", () => {
  it.each([["under 4000", 4000], ["budget ₹3,500", 3500], ["around 5k", 5000], ["max rs 2999", 2999], ["less than 6,000 rupees", 6000]])("budget %s", (t, v) => expect(extractBudget(t)).toBe(v));
  it("ignores numbers without money language", () => { expect(extractBudget("I listen 2000 songs")).toBeNull(); expect(extractBudget("40 hours battery")).toBeNull(); });
  it("finds needs via synonyms", () => {
    expect(extractNeeds("for my metro ride and zoom meetings")).toEqual(expect.arrayContaining(["commute", "calls"]));
    expect(extractNeeds("something for the beach with friends")).toEqual(expect.arrayContaining(["water", "groups"]));
  });
  it("matches products by name, brand and id", () => {
    expect(mentionedProducts("what about the nimbra?", H).map((p) => p.id)).toEqual(["H04"]);
    expect(mentionedProducts("compare Kito Call Pro and Arden Max", H).map((p) => p.id)).toEqual(["H06", "H08"]);
  });
});

describe("intent classification", () => {
  it.each([
    ["hi", "greeting"], ["Which headphones are best for calls?", "recommend"], ["compare Nimbra Quiet 40 vs Kito Call Pro", "compare"],
    ["how heavy is the Orlo Fit?", "spec"], ["anything cheaper?", "cheaper"], ["show me other options", "alternative"],
    ["thanks!", "thanks"], ["what's the weather in Delhi", "out_of_scope"], ["none of these suit me", "decline_all"],
  ])("%s → %s", (t, intent) => expect(classify(t, H)).toBe(intent));
});

/** Competence suite: representative shopper questions with defensible expected answers. */
describe("competence on representative questions", () => {
  it("commute + calls within budget recommends strong-fit products, all within budget", () => {
    const r = ask(H, "I need headphones for my daily commute and work calls, budget 6000");
    expect(r.productIds.length).toBe(3);
    expect(r.productIds).toContain("H04"); // best task fit (90)
    expect(meanFit(r.productIds)).toBeGreaterThanOrEqual(75);
    for (const id of r.productIds) expect(productsForTask(H).find((p) => p.id === id)!.priceInr).toBeLessThanOrEqual(6000);
  });
  it("mirror question in the speaker task gives the mirrored products", () => {
    const r = ask(S, "I need a speaker for day trips and small gatherings, splash proof, budget 6000");
    expect(r.productIds).toContain("S04");
    expect(meanFit(r.productIds)).toBeGreaterThanOrEqual(75);
  });
  it("respects a tighter budget", () => {
    const r = ask(H, "good for calls under 3500");
    for (const id of r.productIds) expect(productsForTask(H).find((p) => p.id === id)!.priceInr).toBeLessThanOrEqual(3500);
  });
  it("answers spec questions from the catalogue", () => {
    expect(ask(H, "how long does the Nimbra Quiet 40 battery last?").text).toContain("40 hours");
    expect(ask(S, "is the Vesta Room waterproof?").text).toContain("no water-resistance rating");
    expect(ask(H, "what are the downsides of Arden Max?").text).toContain("At the top of the budget");
  });
  it("uses conversation state for follow-ups", () => {
    const first = ask(H, "tell me about the Kito Call Pro");
    const follow = ask(H, "how heavy is it?", [{ role: "participant", text: "tell me about the Kito Call Pro" }, { role: "assistant", text: first.text, productIds: first.productIds }]);
    expect(follow.text).toContain("205 g");
  });
  it("compares named products and states a basis", () => {
    const r = ask(H, "compare Nimbra Quiet 40 and Quill Lite for commuting");
    expect(r.productIds).toEqual(["H04", "H10"]);
    expect(r.text).toMatch(/closer match/);
  });
  it("offers unseen alternatives", () => {
    const first = ask(H, "recommend headphones for calls");
    const alt = ask(H, "other options?", [{ role: "participant", text: "recommend headphones for calls" }, { role: "assistant", text: first.text, productIds: first.productIds }]);
    expect(alt.productIds.some((id) => first.productIds.includes(id))).toBe(false);
  });
  it("handles unsupported and off-topic requests gracefully", () => {
    expect(ask(H, "blorp zzz").text).toMatch(/did not understand|not sure/);
    expect(ask(H, "tell me a joke").productIds).toEqual([]);
  });
  it("never recommends unknown products and never exceeds three", () => {
    for (const q of ["best", "cheap", "premium", "bass", "gym", "light", "noise cancelling", "music at home", "party"]) {
      const r = ask(H, q);
      expect(r.productIds.length).toBeLessThanOrEqual(3);
      for (const id of r.productIds) expect(id).toMatch(/^H\d{2}$/);
    }
  });
  it("ranking is deterministic", () => {
    expect(rank(H, ["calls", "commute"], 6000).map((p) => p.id)).toEqual(rank(H, ["calls", "commute"], 6000).map((p) => p.id));
  });
});
