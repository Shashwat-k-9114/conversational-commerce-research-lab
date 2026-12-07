import { eq, sql } from "drizzle-orm";
import { expect } from "vitest";
import * as P from "@/lib/server/participant";
import { postTaskItems } from "@/lib/questionnaire";
import { db, schema } from "@/lib/db";
import { syncConfigVersion } from "@/lib/server/lab";
import type { Researcher } from "@/lib/server/auth";

export async function resetDb() {
  await db().execute(sql`truncate table behavioural_events, recommendations, conversation_messages, selections, questionnaire_responses,
    experimental_sessions, sequence_assignments, allocation_slots, baseline_responses, consents, eligibility_responses, data_quality_flags,
    participant_exclusions, technical_errors, participants, withdrawal_requests, llm_quota_days, llm_inflight, rate_limits, visit_counters,
    export_manifests, config_approvals, config_versions, lifecycle_transitions, protocol_deviations, audit_log, researcher_sessions,
    researcher_invites, researchers restart identity cascade`);
  await db().execute(sql`update experiments set lifecycle_state = 'APPROVAL_PENDING', ethics_status = 'NOT_SUBMITTED', ethics_reference = null,
    preregistration_url = null, active_config_version_id = null, enrolment_paused = false, main_target = 100, main_hard_cap = 110 where id = 'cc-lab-2027'`);
  await syncConfigVersion();
}

export async function researchers(): Promise<[Researcher, Researcher]> {
  const rows = await db().insert(schema.researchers).values([
    { email: "shashwat@test.local", displayName: "Shashwat (test)" },
    { email: "viddushi@test.local", displayName: "Viddushi (test)" },
  ]).returning();
  return rows.map((r) => ({ id: r.id, email: r.email, displayName: r.displayName })) as [Researcher, Researcher];
}

export const device = { deviceCategory: "mobile", osFamily: "Android", browserFamily: "Chrome", viewportCategory: "xs(<400)", browserLanguage: "en-IN", utcOffsetBucket: "UTC+6" };
export const eligible = { isAdult: true, understandsEnglish: true, shoppedOnlineLast12m: true, previouslyParticipated: false };
export const baseline = { ageBracket: "25-34", country: "India", region: "North", onlineShoppingFreq: "weekly", chatbotUseFreq: "monthly", genAiUseFreq: "daily", aiFamiliarity: 5, techConfidence: 6 } as const;
export const ACKS = { readInformation: true, voluntary: true, noPersonalInfoInChat: true, aiProcessing: true, dataUse: true, adult: true };

export async function load(id: string) {
  const [p] = await db().select().from(schema.participants).where(eq(schema.participants.id, id));
  return p!;
}
export async function newParticipant(cohort: P.Cohort = "SYNTHETIC") {
  const { participant } = await P.startParticipant({ eligibility: eligible, device, source: "direct", campaign: null, cohortOverride: cohort });
  return participant;
}
export function answersFor(items: ReturnType<typeof postTaskItems>, v = 5) {
  return Object.fromEntries(items.map((i) => [i.id, i.id === "attn01" ? 2 : i.kind === "text" ? null : v]));
}

/** Drives one participant through the whole study via the service layer. Returns their id. */
export async function completeJourney(cohort: P.Cohort = "SYNTHETIC", opts: { chooseNoneInTask2?: boolean } = {}) {
  let p = await newParticipant(cohort);
  const c = await P.recordConsent(p, { decision: "AGREED", acknowledgements: ACKS, transcriptRetention: false });
  expect(c.withdrawalCode).toMatch(/^[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}$/);
  p = await load(p.id);
  expect((await P.submitBaseline(p, baseline)).stage).toBe("TASK_1");
  for (const period of [1, 2] as const) {
    p = await load(p.id);
    const r = await P.chat(p, { message: "I need something for my commute and calls under 5000", idempotencyKey: crypto.randomUUID(), clientHistory: [] });
    expect(r.error).toBeUndefined();
    expect(r.reply.text.length).toBeGreaterThan(0);
    const st = await P.publicState(await load(p.id));
    const products = (st as { products: { id: string }[] }).products;
    const choose = period === 2 && opts.chooseNoneInTask2 ? null : products[3]!.id;
    await P.select(await load(p.id), { productId: choose, selectionChanges: 1 });
    p = await load(p.id);
    const q = await P.questionnaireFor(p);
    await P.submitQuestionnaire(p, answersFor(q.items as ReturnType<typeof postTaskItems>));
  }
  p = await load(p.id);
  expect(p.stage).toBe("FINAL");
  await P.submitQuestionnaire(p, { pref01: 1, useful01: 2, mc01: 1, fb01: "My name is Asha Rao, email asha@x.com" });
  return p.id;
}


/** Drizzle wraps driver errors; match against the underlying Postgres message. */
export async function expectDbError(p: Promise<unknown>, re: RegExp) {
  let err: unknown = null;
  try { await p; } catch (e) { err = e; }
  expect(err, "expected the database to refuse").not.toBeNull();
  const msg = `${(err as Error).message} ${String((err as { cause?: Error }).cause?.message ?? "")}`;
  expect(msg).toMatch(re);
}
