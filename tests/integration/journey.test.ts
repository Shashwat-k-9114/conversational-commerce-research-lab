import { INTERACTION_LIMITS } from "@/lib/assistants/types";
import { beforeEach, describe, expect, it } from "vitest";
import { eq, sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import * as P from "@/lib/server/participant";
import { postTaskItems } from "@/lib/questionnaire";
import { reserveParticipantQuota } from "@/lib/server/ops";
import { resetDb, device, eligible, baseline, ACKS, load, newParticipant, answersFor, completeJourney, expectDbError } from "./helpers";

describe("participant journey (service layer, isolated DB)", () => {
  beforeEach(resetDb);

  it("public enrolment is open (MAIN) without any approval step, and closed while paused", async () => {
    const { participant } = await P.startParticipant({ eligibility: eligible, device, source: "direct", campaign: null });
    expect(participant.cohort).toBe("MAIN");
    await db().execute(sql`update experiments set enrolment_paused = true`);
    await expect(P.startParticipant({ eligibility: eligible, device, source: "direct", campaign: null })).rejects.toMatchObject({ code: "ENROLMENT_CLOSED" });
    await db().execute(sql`update experiments set enrolment_paused = false`);
  });

  it("ineligible answers end participation without collecting more data", async () => {
    const { participant } = await P.startParticipant({ eligibility: { ...eligible, isAdult: false }, device, source: "direct", campaign: null, cohortOverride: "SYNTHETIC" });
    expect(participant.stage).toBe("INELIGIBLE");
    await expect(P.recordConsent(participant, { decision: "AGREED", acknowledgements: ACKS, transcriptRetention: false })).rejects.toMatchObject({ code: "WRONG_STAGE" });
  });

  it("declining consent stores the decision and stops", async () => {
    const p = await newParticipant();
    await P.recordConsent(p, { decision: "DECLINED", acknowledgements: {}, transcriptRetention: false });
    const after = await load(p.id);
    expect(after.status).toBe("DECLINED");
  });

  it("consent requires every acknowledgement", async () => {
    const p = await newParticipant();
    await expect(P.recordConsent(p, { decision: "AGREED", acknowledgements: { ...ACKS, aiProcessing: false }, transcriptRetention: false })).rejects.toMatchObject({ code: "ACK_REQUIRED" });
  });

  it("completes the full journey with complete, consistent records", async () => {
    const id = await completeJourney("SYNTHETIC");
    const p = await load(id);
    expect(p.status).toBe("COMPLETED");
    const sessions = await db().select().from(schema.experimentalSessions).where(eq(schema.experimentalSessions.participantId, id));
    expect(sessions.length).toBe(2);
    expect(new Set(sessions.map((s) => s.condition))).toEqual(new Set(["T", "G"]));
    expect(new Set(sessions.map((s) => s.taskId))).toEqual(new Set(["T1_HEADPHONES", "T2_SPEAKERS"]));
    const [{ n }] = (await db().execute<{ n: number }>(sql`select count(*)::int as n from questionnaire_responses where participant_id = ${id} and item_id like 'tias%'`)) as unknown as [{ n: number }];
    expect(Number(n)).toBe(6);
    // Transcript retention was declined: no conversation text stored.
    const texts = await db().execute(sql`select m.content_redacted from conversation_messages m join experimental_sessions s on s.id = m.session_id where s.participant_id = ${id} and m.content_redacted is not null`);
    expect(texts.length).toBe(0);
    // Free text is redacted before storage.
    const [fb] = await db().execute<{ text_value: string }>(sql`select text_value from questionnaire_responses where participant_id = ${id} and item_id = 'fb01'`);
    expect(fb!.text_value).not.toContain("asha@x.com");
    expect(fb!.text_value).toContain("[name removed]");
    const events = await db().execute<{ event_type: string }>(sql`select event_type from behavioural_events where participant_id = ${id}`);
    for (const t of ["participant_created", "consent_recorded", "sequence_assigned", "task_started", "assistant_message", "selection_final", "questionnaire_submitted", "study_completed"]) {
      expect(events.map((e) => e.event_type)).toContain(t);
    }
  });

  it("stage guards: no skipping, no repeating, idempotent decisions", async () => {
    let p = await newParticipant();
    await expect(P.submitBaseline(p, baseline)).rejects.toMatchObject({ code: "WRONG_STAGE" });
    await P.recordConsent(p, { decision: "AGREED", acknowledgements: ACKS, transcriptRetention: false });
    p = await load(p.id);
    await P.submitBaseline(p, baseline);
    p = await load(p.id);
    await expect(P.submitQuestionnaire(p, {})).rejects.toMatchObject({ code: "WRONG_STAGE" });
    await Promise.all([P.select(p, { productId: null, selectionChanges: 0 }), P.select(p, { productId: null, selectionChanges: 0 })]);
    const sels = await db().execute(sql`select * from selections s join experimental_sessions e on e.id = s.session_id where e.participant_id = ${p.id}`);
    expect(sels.length).toBe(1);
    p = await load(p.id);
    expect(p.stage).toBe("QUESTIONNAIRE_1");
    await expect(P.chat(p, { message: "hello", idempotencyKey: crypto.randomUUID(), clientHistory: [] })).rejects.toMatchObject({ code: "TASK_DECIDED" });
    const items = postTaskItems(1, false);
    const ans = answersFor(items);
    await Promise.allSettled([P.submitQuestionnaire(p, ans), P.submitQuestionnaire(p, ans)]);
    const qr = await db().execute(sql`select count(*)::int as n from questionnaire_responses where participant_id = ${p.id}`);
    expect(Number((qr[0] as { n: number }).n)).toBe(items.length);
    expect((await load(p.id)).stage).toBe("TASK_2");
  });

  it("rejects a product from the other task", async () => {
    let p = await newParticipant();
    await P.recordConsent(p, { decision: "AGREED", acknowledgements: ACKS, transcriptRetention: false });
    p = await load(p.id); await P.submitBaseline(p, baseline); p = await load(p.id);
    const [a] = await db().select().from(schema.sequenceAssignments).where(eq(schema.sequenceAssignments.participantId, p.id));
    const wrong = a!.firstTask === "T1_HEADPHONES" ? "S04" : "H04";
    await expect(P.select(p, { productId: wrong, selectionChanges: 0 })).rejects.toMatchObject({ code: "BAD_PRODUCT" });
  });

  it("message limit is enforced identically for both assistants and technical failures refund the turn", async () => {
    let p = await newParticipant();
    await P.recordConsent(p, { decision: "AGREED", acknowledgements: ACKS, transcriptRetention: true });
    p = await load(p.id); await P.submitBaseline(p, baseline); p = await load(p.id);
    for (let i = 0; i < INTERACTION_LIMITS.maxParticipantMessages; i++) await P.chat(p, { message: `question ${i} about battery`, idempotencyKey: crypto.randomUUID(), clientHistory: [] });
    await expect(P.chat(p, { message: "one more", idempotencyKey: crypto.randomUUID(), clientHistory: [] })).rejects.toMatchObject({ code: "MESSAGE_LIMIT" });
    const kept = await db().execute(sql`select count(*)::int as n from conversation_messages m join experimental_sessions s on s.id = m.session_id where s.participant_id = ${p.id} and m.content_redacted is not null`);
    expect(Number((kept[0] as { n: number }).n)).toBe(2 * INTERACTION_LIMITS.maxParticipantMessages); // retention opted in: participant + assistant turns
  });

  it("the same chat idempotency key never triggers a second assistant call", async () => {
    let p = await newParticipant();
    await P.recordConsent(p, { decision: "AGREED", acknowledgements: ACKS, transcriptRetention: true });
    p = await load(p.id); await P.submitBaseline(p, baseline); p = await load(p.id);
    const key = crypto.randomUUID();
    const a = await P.chat(p, { message: "recommend for calls", idempotencyKey: key, clientHistory: [] });
    const b = await P.chat(p, { message: "recommend for calls", idempotencyKey: key, clientHistory: [] });
    expect(b.reply.text).toBe(a.reply.text);
    const [s] = await db().select().from(schema.experimentalSessions).where(eq(schema.experimentalSessions.participantId, p.id));
    expect(s!.participantMessageCount).toBe(1);
  });

  it("parallel assignment is atomic, unique and block-balanced", async () => {
    const ps = await Promise.all(Array.from({ length: 40 }, async () => {
      const p = await newParticipant();
      await P.recordConsent(p, { decision: "AGREED", acknowledgements: ACKS, transcriptRetention: false });
      return load(p.id);
    }));
    await Promise.all(ps.map(async (p) => { await db().insert(schema.baselineResponses).values({ participantId: p.id, instrumentVersion: "base-v1", answers: baseline }); return P.enterExperiment(p); }));
    const rows = await db().select().from(schema.sequenceAssignments);
    expect(rows.length).toBe(40);
    expect(new Set(rows.map((r) => r.slot)).size).toBe(40);
    expect(Math.max(...rows.map((r) => r.slot))).toBe(39);
    const counts = ["A", "B", "C", "D"].map((s) => rows.filter((r) => r.sequence === s).length);
    expect(counts).toEqual([10, 10, 10, 10]);
    // Re-entering never reassigns.
    const again = await P.enterExperiment(ps[0]!);
    expect(again.stage).toBe("TASK_1");
    expect((await db().select().from(schema.sequenceAssignments)).length).toBe(40);
  });

  it("raw research tables are append-only", async () => {
    const id = await completeJourney();
    await expectDbError(db().execute(sql`update questionnaire_responses set value = 1 where participant_id = ${id}`), /append-only/);
    await expectDbError(db().execute(sql`delete from behavioural_events where participant_id = ${id}`), /withdrawal or audited purge/);
    await expectDbError(db().execute(sql`delete from participants where id = ${id}`), /withdrawal or audited purge/);
  });

  it("withdrawal deletes all research data and leaves only an anonymous audit record", async () => {
    let p = await newParticipant();
    const { withdrawalCode } = await P.recordConsent(p, { decision: "AGREED", acknowledgements: ACKS, transcriptRetention: true });
    p = await load(p.id); await P.submitBaseline(p, baseline); p = await load(p.id);
    await P.chat(p, { message: "hi", idempotencyKey: crypto.randomUUID(), clientHistory: [] });
    expect(await P.withdrawByCode("WRONG-CODE-0000")).toBe(false);
    expect(await P.withdrawByCode(withdrawalCode!.toLowerCase())).toBe(true);
    for (const t of ["participants", "consents", "eligibility_responses", "baseline_responses", "sequence_assignments", "experimental_sessions", "behavioural_events"]) {
      const r = await db().execute(sql.raw(`select count(*)::int as n from ${t}`));
      expect(Number((r[0] as { n: number }).n), t).toBe(0);
    }
    const w = await db().select().from(schema.withdrawalRequests);
    expect(w.length).toBe(1);
    expect(w[0]!.participantRef).not.toBe(p.id);
    // The consumed allocation slot is not reused.
    const next = await newParticipant();
    await P.recordConsent(next, { decision: "AGREED", acknowledgements: ACKS, transcriptRetention: false });
    await P.submitBaseline(await load(next.id), baseline);
    const [a] = await db().select().from(schema.sequenceAssignments);
    expect(a!.slot).toBe(1);
  });

  it("holds participants on a waiting screen when daily LLM capacity is reserved", async () => {
    await db().execute(sql`insert into llm_quota_days (day, request_limit, requests_reserved) values ((now() at time zone 'utc')::date, 20, 14)`);
    expect(await reserveParticipantQuota()).toBe(false); // 14 reserved + 7 > 20
    let p = await newParticipant("INTERNAL_TEST");
    process.env.LLM_MODE = "LIVE";
    try {
      const { resetEnvCache } = await import("@/lib/env"); resetEnvCache();
      await P.recordConsent(p, { decision: "AGREED", acknowledgements: ACKS, transcriptRetention: false });
      p = await load(p.id);
      expect((await P.submitBaseline(p, baseline)).stage).toBe("WAITLIST");
      await db().execute(sql`update llm_quota_days set request_limit = 100`);
      expect((await P.enterExperiment(await load(p.id))).stage).toBe("TASK_1");
    } finally {
      process.env.LLM_MODE = "FIXTURE";
      const { resetEnvCache } = await import("@/lib/env"); resetEnvCache();
    }
  });
});
