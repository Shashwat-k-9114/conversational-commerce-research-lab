import { describe, expect, it } from "vitest";
import { blockOrder, generateSlots, SEQUENCE_PLAN, SEQUENCES, seedHash } from "@/lib/randomisation";

const SEED = "unit-test-seed-abcdefghijklmnop";

describe("permuted-block randomisation", () => {
  it("every block is a permutation of A–D", () => {
    for (let b = 0; b < 200; b++) expect([...blockOrder(SEED, "MAIN", b)].sort()).toEqual([...SEQUENCES]);
  });
  it("is deterministic for a seed and differs across seeds and cohorts", () => {
    expect(blockOrder(SEED, "MAIN", 7)).toEqual(blockOrder(SEED, "MAIN", 7));
    const a = Array.from({ length: 30 }, (_, b) => blockOrder(SEED, "MAIN", b).join("")).join("|");
    const b = Array.from({ length: 30 }, (_, i) => blockOrder(SEED + "x", "MAIN", i).join("")).join("|");
    const c = Array.from({ length: 30 }, (_, i) => blockOrder(SEED, "PILOT", i).join("")).join("|");
    expect(a).not.toEqual(b);
    expect(a).not.toEqual(c);
  });
  it("is exactly balanced after every complete block", () => {
    const slots = generateSlots(SEED, "MAIN", 0, 100);
    const counts = Object.fromEntries(SEQUENCES.map((s) => [s, slots.filter((x) => x.sequence === s).length]));
    expect(counts).toEqual({ A: 25, B: 25, C: 25, D: 25 });
    for (let n = 1; n <= 100; n++) {
      const c = SEQUENCES.map((s) => slots.slice(0, n).filter((x) => x.sequence === s).length);
      expect(Math.max(...c) - Math.min(...c)).toBeLessThanOrEqual(1);
    }
  });
  it("is not trivially periodic (orders vary across blocks)", () => {
    const orders = new Set(Array.from({ length: 50 }, (_, b) => blockOrder(SEED, "MAIN", b).join("")));
    expect(orders.size).toBeGreaterThan(8);
  });
  it("the plan crosses condition order with task", () => {
    const firsts = SEQUENCES.map((s) => `${SEQUENCE_PLAN[s].first.condition}${SEQUENCE_PLAN[s].first.task}`);
    expect(new Set(firsts).size).toBe(4);
    for (const s of SEQUENCES) expect(SEQUENCE_PLAN[s].first.condition).not.toBe(SEQUENCE_PLAN[s].second.condition);
    for (const s of SEQUENCES) expect(SEQUENCE_PLAN[s].first.task).not.toBe(SEQUENCE_PLAN[s].second.task);
  });
  it("rejects weak seeds and fingerprints seeds", () => {
    expect(() => blockOrder("short", "MAIN", 0)).toThrow();
    expect(seedHash(SEED)).toMatch(/^[0-9a-f]{64}$/);
  });
});
