/**
 * Permuted-block randomisation (block size 4, one of each sequence A–D per block), generated
 * deterministically from a secret seed so the whole allocation list can be reproduced and audited
 * after unblinding. See docs/RANDOMISATION_METHOD.md.
 *
 *   order(block b, cohort c) = FisherYates([A,B,C,D], stream = HMAC-SHA256(seed, `${c}:${b}:${i}`))
 *
 * The seed itself is stored only as an environment secret (ALLOCATION_SEED); the database stores its
 * SHA-256 so the seed can be verified when it is published at dataset freeze.
 */
import { createHash, createHmac } from "node:crypto";
import type { TaskId } from "./catalogue";

export const SEQUENCES = ["A", "B", "C", "D"] as const;
export type Sequence = (typeof SEQUENCES)[number];
export type Condition = "T" | "G";

export const SEQUENCE_PLAN: Record<Sequence, { first: { condition: Condition; task: TaskId }; second: { condition: Condition; task: TaskId } }> = {
  A: { first: { condition: "T", task: "T1_HEADPHONES" }, second: { condition: "G", task: "T2_SPEAKERS" } },
  B: { first: { condition: "G", task: "T1_HEADPHONES" }, second: { condition: "T", task: "T2_SPEAKERS" } },
  C: { first: { condition: "T", task: "T2_SPEAKERS" }, second: { condition: "G", task: "T1_HEADPHONES" } },
  D: { first: { condition: "G", task: "T2_SPEAKERS" }, second: { condition: "T", task: "T1_HEADPHONES" } },
};

export function seedHash(seed: string): string {
  return createHash("sha256").update(seed).digest("hex");
}

function uniform(seed: string, label: string): number {
  const h = createHmac("sha256", seed).update(label).digest();
  return h.readUInt32BE(0) / 2 ** 32; // [0,1)
}

export function blockOrder(seed: string, cohort: string, block: number): Sequence[] {
  if (!seed || seed.length < 16) throw new Error("ALLOCATION_SEED must be at least 16 characters");
  const arr: Sequence[] = [...SEQUENCES];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(uniform(seed, `${cohort}:${block}:${i}`) * (i + 1));
    [arr[i], arr[j]] = [arr[j]!, arr[i]!];
  }
  return arr;
}

/** Slots `fromSlot..fromSlot+count-1` (0-based), with their block and sequence. */
export function generateSlots(seed: string, cohort: string, fromSlot: number, count: number) {
  const out: { slot: number; block: number; sequence: Sequence }[] = [];
  for (let s = fromSlot; s < fromSlot + count; s++) {
    const block = Math.floor(s / 4);
    out.push({ slot: s, block, sequence: blockOrder(seed, cohort, block)[s % 4]! });
  }
  return out;
}
