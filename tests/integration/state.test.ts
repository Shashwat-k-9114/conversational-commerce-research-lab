import { beforeEach, describe, expect, it } from "vitest";
import * as P from "@/lib/server/participant";
import { resetDb, newParticipant, load, baseline, ACKS, answersFor } from "./helpers";
import type { postTaskItems } from "@/lib/questionnaire";

describe("public state per stage (what the client renders)", () => {
  beforeEach(resetDb);
  it("every reachable stage returns the data its screen needs", async () => {
    let p = await newParticipant();
    expect((await P.publicState(p)).stage).toBe("CONSENT");
    await P.recordConsent(p, { decision: "AGREED", acknowledgements: ACKS, transcriptRetention: false });
    p = await load(p.id); await P.submitBaseline(p, baseline);
    for (const period of [1, 2]) {
      p = await load(p.id);
      const t = (await P.publicState(p)) as { products?: unknown[]; task?: unknown };
      expect(t.products?.length, `TASK_${period}`).toBe(10);
      expect(t.task).toBeTruthy();
      await P.select(p, { productId: null, selectionChanges: 0 });
      p = await load(p.id);
      const q = (await P.publicState(p)) as { questionnaire?: { items: unknown[] } };
      expect(q.questionnaire?.items.length, `QUESTIONNAIRE_${period}`).toBeGreaterThan(10);
      await P.submitQuestionnaire(p, answersFor(q.questionnaire!.items as ReturnType<typeof postTaskItems>));
    }
    p = await load(p.id);
    const f = (await P.publicState(p)) as { stage: string; questionnaire?: { block: string; items: unknown[] } };
    expect(f.stage).toBe("FINAL");
    expect(f.questionnaire?.block).toBe("FINAL");
    expect(f.questionnaire?.items.length).toBe(4);
  });
});

describe("final block idempotency", () => {
  beforeEach(resetDb);
  it("concurrent duplicate FINAL submissions store exactly one set of answers", async () => {
    let p = await newParticipant();
    await P.recordConsent(p, { decision: "AGREED", acknowledgements: ACKS, transcriptRetention: false });
    p = await load(p.id); await P.submitBaseline(p, baseline);
    for (let i = 0; i < 2; i++) {
      p = await load(p.id); await P.select(p, { productId: null, selectionChanges: 0 });
      p = await load(p.id); const q = await P.questionnaireFor(p);
      await P.submitQuestionnaire(p, answersFor(q.items as ReturnType<typeof postTaskItems>));
    }
    p = await load(p.id);
    const ans = { pref01: 1, useful01: 1, mc01: 1, fb01: null };
    await Promise.allSettled([P.submitQuestionnaire(p, ans), P.submitQuestionnaire(p, ans), P.submitQuestionnaire(p, ans)]);
    const { db } = await import("@/lib/db");
    const { sql } = await import("drizzle-orm");
    const r = await db().execute<{ n: number }>(sql`select count(*)::int as n from questionnaire_responses where participant_id = ${p.id} and block = 'FINAL'`);
    expect(Number(r[0]!.n)).toBe(4);
    expect((await load(p.id)).status).toBe("COMPLETED");
  });
});
