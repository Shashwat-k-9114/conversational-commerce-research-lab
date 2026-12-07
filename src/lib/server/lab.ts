import { and, desc, eq, sql } from "drizzle-orm";
import { createHmac } from "node:crypto";
import { db, schema } from "@/lib/db";
import { env } from "@/lib/env";
import { CATALOGUE_VERSION, PRODUCTS, TASKS } from "@/lib/catalogue";
import { LLM_CONFIG, systemPrompt } from "@/lib/assistants/llm";
import { TRADITIONAL_VERSION } from "@/lib/assistants/traditional";
import { INTERACTION_LIMITS } from "@/lib/assistants/types";
import { FINAL_ITEMS, FINAL_VERSION, POST_TASK_VERSION, postTaskItems, BASELINE_VERSION, SCORING_RULES } from "@/lib/questionnaire";
import { SEQUENCE_PLAN, seedHash } from "@/lib/randomisation";
import { transitionBlockers, outcomesUnblinded, type LifecycleState } from "@/lib/lifecycle";
import { CONSENT_VERSION, StudyError } from "./participant";
import { audit, getExperiment, quotaStatus } from "./ops";
import { sha256 } from "./security";
import type { Researcher } from "./auth";

/* ------------------------------------------------------------------ configuration bundle */

export function configBundle() {
  return {
    experiment: env().EXPERIMENT_ID,
    catalogueVersion: CATALOGUE_VERSION,
    catalogueSha256: sha256(JSON.stringify(PRODUCTS)),
    tasks: TASKS,
    sequences: SEQUENCE_PLAN,
    assistants: {
      T: { id: TRADITIONAL_VERSION, generative: false, responseDelayMs: env().TRADITIONAL_DELAY_MS },
      G: { id: LLM_CONFIG.id, provider: LLM_CONFIG.provider, model: LLM_CONFIG.model, promptVersion: LLM_CONFIG.promptVersion,
        settings: LLM_CONFIG.settings, promptSha256: { T1_HEADPHONES: sha256(systemPrompt("T1_HEADPHONES")), T2_SPEAKERS: sha256(systemPrompt("T2_SPEAKERS")) } },
    },
    limits: INTERACTION_LIMITS,
    instruments: { baseline: BASELINE_VERSION, postTask: POST_TASK_VERSION, final: FINAL_VERSION,
      postTaskItemsPeriod1: postTaskItems(1, true).map((i) => i.id), postTaskItemsPeriod2: postTaskItems(2, true).map((i) => i.id),
      finalItems: FINAL_ITEMS.map((i) => i.id), scoring: SCORING_RULES },
    consentVersion: CONSENT_VERSION,
    allocation: { method: "permuted blocks of 4, HMAC-SHA256 seeded Fisher–Yates", seedSha256: seedHash(env().ALLOCATION_SEED) },
  };
}

export function configId(hash: string) {
  return `cfg-${hash.slice(0, 12)}`;
}

/** Creates/activates a DRAFT config version for the current code, unless collection has started. */
export async function syncConfigVersion() {
  const exp = await getExperiment();
  const content = configBundle();
  const hash = sha256(JSON.stringify(content));
  const id = configId(hash);
  const locked = ["LIVE_COLLECTION", "COLLECTION_PAUSED", "COLLECTION_CLOSED", "DATASET_FROZEN", "ANALYSIS_UNLOCKED"].includes(exp.lifecycleState);
  if (exp.activeConfigVersionId === id) return { id, changed: false, locked };
  if (locked) return { id: exp.activeConfigVersionId, changed: false, locked, mismatch: true };
  await db().transaction(async (tx) => {
    await tx.insert(schema.configVersions).values({ id, experimentId: exp.id, status: "DRAFT", contentHash: hash, content }).onConflictDoNothing();
    if (exp.activeConfigVersionId) await tx.update(schema.configVersions).set({ status: "SUPERSEDED" }).where(eq(schema.configVersions.id, exp.activeConfigVersionId));
    await tx.update(schema.experiments).set({ activeConfigVersionId: id, allocationSeedHash: content.allocation.seedSha256, updatedAt: new Date() }).where(eq(schema.experiments.id, exp.id));
  });
  return { id, changed: true, locked };
}

export async function approvals(configVersionId: string | null) {
  if (!configVersionId) return [];
  return db().select({ researcherId: schema.configApprovals.researcherId, name: schema.researchers.displayName, createdAt: schema.configApprovals.createdAt })
    .from(schema.configApprovals).innerJoin(schema.researchers, eq(schema.researchers.id, schema.configApprovals.researcherId))
    .where(eq(schema.configApprovals.configVersionId, configVersionId));
}

async function researcherCount() {
  const [r] = await db().execute<{ n: number }>(sql`select count(*)::int as n from researchers where disabled = false`);
  return Number(r?.n ?? 0);
}

export async function configApproved(configVersionId: string | null) {
  if (!configVersionId) return false;
  const a = await approvals(configVersionId);
  return a.length >= Math.max(2, await researcherCount());
}

export async function approveConfig(r: Researcher, statement: string) {
  const exp = await getExperiment();
  if (!exp.activeConfigVersionId) throw new StudyError(409, "NO_CONFIG", "No configuration to approve.");
  await db().insert(schema.configApprovals).values({ configVersionId: exp.activeConfigVersionId, researcherId: r.id, statement }).onConflictDoNothing();
  if (await configApproved(exp.activeConfigVersionId)) {
    await db().update(schema.configVersions).set({ status: "APPROVED", approvedAt: new Date(), approvedBy: r.id }).where(eq(schema.configVersions.id, exp.activeConfigVersionId));
  }
  await audit(r.id, "CONFIG_APPROVED", exp.activeConfigVersionId, { statement });
}

export const ETHICS_STATUSES = ["NOT_SUBMITTED", "SUBMITTED", "APPROVED", "EXEMPT_DETERMINED", "REJECTED"] as const;

export async function recordEthics(r: Researcher, status: (typeof ETHICS_STATUSES)[number], reference: string) {
  const exp = await getExperiment();
  if ((status === "APPROVED" || status === "EXEMPT_DETERMINED") && reference.trim().length < 4) {
    throw new StudyError(422, "REFERENCE_REQUIRED", "Record the approving body and reference/letter identifier.");
  }
  await db().update(schema.experiments).set({ ethicsStatus: status, ethicsReference: reference.trim().slice(0, 300), ethicsRecordedAt: new Date(), ethicsRecordedBy: r.id, updatedAt: new Date() }).where(eq(schema.experiments.id, exp.id));
  await audit(r.id, "ETHICS_STATUS_RECORDED", exp.id, { status, reference });
}

export async function setPreregistration(r: Researcher, url: string) {
  if (!/^https:\/\/(osf\.io|aspredicted\.org|www\.osf\.io)\//.test(url)) throw new StudyError(422, "BAD_URL", "Use an osf.io or aspredicted.org URL.");
  const exp = await getExperiment();
  await db().update(schema.experiments).set({ preregistrationUrl: url, updatedAt: new Date() }).where(eq(schema.experiments.id, exp.id));
  await audit(r.id, "PREREGISTRATION_RECORDED", exp.id, { url });
}

export async function qualityReviewComplete() {
  const [r] = await db().execute<{ n: number }>(sql`
    select count(*)::int as n from data_quality_flags f join participants p on p.id = f.participant_id
    where p.cohort = 'MAIN' and f.severity in ('REVIEW','PREREGISTERED_EXCLUSION')
      and not exists (select 1 from participant_exclusions e where e.participant_id = f.participant_id and e.rule = f.rule)`);
  return Number(r?.n ?? 0) === 0;
}

export async function transition(r: Researcher, to: LifecycleState, reason: string) {
  const exp = await getExperiment();
  if (to === "DATASET_FROZEN") await runQualityRules();
  const blockers = transitionBlockers(exp.lifecycleState, to, {
    ethicsStatus: exp.ethicsStatus,
    configApproved: await configApproved(exp.activeConfigVersionId),
    preregistrationUrl: exp.preregistrationUrl,
    qualityReviewComplete: await qualityReviewComplete(),
  });
  if (reason.trim().length < 5) blockers.push("Give a reason (at least 5 characters)");
  if (blockers.length) throw new StudyError(409, "TRANSITION_BLOCKED", blockers.join(". "));
  await db().transaction(async (tx) => {
    const moved = await tx.update(schema.experiments).set({ lifecycleState: to, enrolmentPaused: to === "COLLECTION_PAUSED", updatedAt: new Date() })
      .where(and(eq(schema.experiments.id, exp.id), eq(schema.experiments.lifecycleState, exp.lifecycleState))).returning();
    if (!moved.length) throw new StudyError(409, "CONFLICT", "State changed concurrently; reload.");
    await tx.insert(schema.lifecycleTransitions).values({ experimentId: exp.id, fromState: exp.lifecycleState, toState: to, reason: reason.trim(), researcherId: r.id });
  });
  await audit(r.id, "LIFECYCLE_TRANSITION", exp.id, { from: exp.lifecycleState, to, reason });
}

export async function setEnrolmentPaused(r: Researcher, paused: boolean) {
  const exp = await getExperiment();
  await db().update(schema.experiments).set({ enrolmentPaused: paused, updatedAt: new Date() }).where(eq(schema.experiments.id, exp.id));
  await audit(r.id, paused ? "ENROLMENT_PAUSED" : "ENROLMENT_RESUMED", exp.id);
}

export async function setTargets(r: Researcher, main: number, hardCap: number, pilot: number) {
  const exp = await getExperiment();
  if (["LIVE_COLLECTION", "COLLECTION_PAUSED", "COLLECTION_CLOSED", "DATASET_FROZEN", "ANALYSIS_UNLOCKED"].includes(exp.lifecycleState)) {
    throw new StudyError(409, "LOCKED", "Targets are preregistered and cannot change after collection opens. Record a protocol deviation instead.");
  }
  if (!(main >= 10 && main <= 1000 && hardCap >= main && hardCap <= main * 1.5 && pilot >= 0 && pilot <= 60)) throw new StudyError(422, "BAD_TARGETS", "Check the targets.");
  await db().update(schema.experiments).set({ mainTarget: main, mainHardCap: hardCap, pilotTarget: pilot, updatedAt: new Date() }).where(eq(schema.experiments.id, exp.id));
  await audit(r.id, "TARGETS_SET", exp.id, { main, hardCap, pilot });
}

export async function addDeviation(r: Researcher, description: string, impact: string) {
  const exp = await getExperiment();
  await db().insert(schema.protocolDeviations).values({ experimentId: exp.id, description: description.slice(0, 2000), impact: impact.slice(0, 1000), researcherId: r.id });
  await audit(r.id, "DEVIATION_RECORDED", exp.id);
}

/* ------------------------------------------------------------------ preview links (internal test mode) */

export function signPreview(expiresAtMs: number, nonce: string) {
  const payload = `${expiresAtMs}.${nonce}`;
  const sig = createHmac("sha256", env().SESSION_PEPPER).update(`preview:${payload}`).digest("base64url").slice(0, 32);
  return `${payload}.${sig}`;
}
export function verifyPreview(token: string | null | undefined): boolean {
  if (!token) return false;
  const [exp, nonce, sig] = token.split(".");
  if (!exp || !nonce || !sig || !/^\d+$/.test(exp) || Number(exp) < Date.now()) return false;
  return signPreview(Number(exp), nonce) === token;
}

/* ------------------------------------------------------------------ data quality */

/** Preregistered rules produce flags; only PREREGISTERED_EXCLUSION flags may lead to exclusion, and
 * only through a recorded human decision. Nothing is excluded automatically. */
export const QUALITY_RULES = {
  Q1_ATTENTION_FAIL: { severity: "PREREGISTERED_EXCLUSION", text: "Failed the instructed-response item (attn01 ≠ 2)." },
  Q2_TOO_FAST: { severity: "PREREGISTERED_EXCLUSION", text: "Total time from consent to completion under 4 minutes." },
  Q3_NO_ENGAGEMENT: { severity: "REVIEW", text: "Sent no message to the assistant in one or both tasks." },
  Q4_STRAIGHTLINE: { severity: "REVIEW", text: "Identical answers to all 12 trust items in a session (reverse-keyed items included)." },
  Q5_TECH_FAILURE: { severity: "REVIEW", text: "Two or more assistant technical errors in one session." },
} as const;

export async function runQualityRules() {
  await db().execute(sql`
    insert into data_quality_flags (participant_id, rule, severity, detail)
    select q.participant_id, 'Q1_ATTENTION_FAIL', 'PREREGISTERED_EXCLUSION', jsonb_build_object('value', q.value)
    from questionnaire_responses q join participants p on p.id = q.participant_id
    where q.item_id = 'attn01' and q.value is distinct from 2 and p.status = 'COMPLETED'
    on conflict do nothing`);
  await db().execute(sql`
    insert into data_quality_flags (participant_id, rule, severity, detail)
    select id, 'Q2_TOO_FAST', 'PREREGISTERED_EXCLUSION', jsonb_build_object('seconds', extract(epoch from completed_at - consented_at)::int)
    from participants where status = 'COMPLETED' and completed_at - consented_at < interval '4 minutes'
    on conflict do nothing`);
  await db().execute(sql`
    insert into data_quality_flags (participant_id, rule, severity, detail)
    select s.participant_id, 'Q3_NO_ENGAGEMENT', 'REVIEW', jsonb_build_object('period', min(s.period))
    from experimental_sessions s join participants p on p.id = s.participant_id
    where p.status = 'COMPLETED' and s.participant_message_count = 0 group by s.participant_id
    on conflict do nothing`);
  await db().execute(sql`
    insert into data_quality_flags (participant_id, rule, severity, detail)
    select q.participant_id, 'Q4_STRAIGHTLINE', 'REVIEW', jsonb_build_object('session', q.session_id)
    from questionnaire_responses q join participants p on p.id = q.participant_id
    where q.item_id like 'tias%' and p.status = 'COMPLETED'
    group by q.participant_id, q.session_id having count(distinct q.value) = 1 and count(*) = 12
    on conflict do nothing`);
  await db().execute(sql`
    insert into data_quality_flags (participant_id, rule, severity, detail)
    select s.participant_id, 'Q5_TECH_FAILURE', 'REVIEW', jsonb_build_object('errors', count(*))
    from technical_errors e join experimental_sessions s on s.id = e.session_id join participants p on p.id = s.participant_id
    where p.status = 'COMPLETED' group by s.participant_id, s.id having count(*) >= 2
    on conflict do nothing`);
}

export async function decideExclusion(r: Researcher, participantId: string, rule: string, decision: "EXCLUDE" | "RETAIN", rationale: string) {
  const exp = await getExperiment();
  if (exp.lifecycleState === "DATASET_FROZEN" || exp.lifecycleState === "ANALYSIS_UNLOCKED") throw new StudyError(409, "FROZEN", "The dataset is frozen.");
  if (rationale.trim().length < 10) throw new StudyError(422, "RATIONALE", "Give a rationale of at least 10 characters.");
  if (decision === "EXCLUDE" && !(rule in QUALITY_RULES && QUALITY_RULES[rule as keyof typeof QUALITY_RULES].severity === "PREREGISTERED_EXCLUSION")) {
    throw new StudyError(422, "NOT_PREREGISTERED", "Only preregistered exclusion rules can exclude a participant.");
  }
  await db().insert(schema.participantExclusions).values({ participantId, rule, decision, rationale: rationale.trim(), researcherId: r.id });
  await audit(r.id, "EXCLUSION_DECISION", participantId, { rule, decision });
}

/** Deletes SYNTHETIC and INTERNAL_TEST participants (never MAIN/PILOT). Audited. */
export async function purgeTestData(r: Researcher) {
  const n = await db().transaction(async (tx) => {
    await tx.execute(sql`select set_config('cclab.purge', 'on', true)`);
    const del = await tx.execute<{ id: string }>(sql`delete from participants where cohort in ('SYNTHETIC','INTERNAL_TEST') returning id`);
    await tx.execute(sql`delete from allocation_slots where cohort in ('SYNTHETIC','INTERNAL_TEST')`);
    return del.length;
  });
  await audit(r.id, "TEST_DATA_PURGED", null, { participants: n });
  return n;
}

/* ------------------------------------------------------------------ dashboard metrics (blinded) */

export async function overview() {
  const exp = await getExperiment();
  const [funnel] = await db().execute<Record<string, number>>(sql`
    select
      count(*) filter (where cohort = 'MAIN')::int as started,
      count(*) filter (where cohort = 'MAIN' and status <> 'INELIGIBLE')::int as eligible,
      count(*) filter (where cohort = 'MAIN' and consented_at is not null)::int as consented,
      count(*) filter (where cohort = 'MAIN' and status = 'ACTIVE' and consented_at is not null)::int as active,
      count(*) filter (where cohort = 'MAIN' and status = 'COMPLETED')::int as completed,
      count(*) filter (where cohort = 'MAIN' and status = 'DECLINED')::int as declined,
      count(*) filter (where cohort = 'PILOT')::int as pilot_started,
      count(*) filter (where cohort = 'PILOT' and status = 'COMPLETED')::int as pilot_completed,
      count(*) filter (where cohort in ('INTERNAL_TEST','SYNTHETIC'))::int as test_records,
      percentile_cont(0.5) within group (order by extract(epoch from completed_at - consented_at)) filter (where cohort = 'MAIN' and status = 'COMPLETED') as median_seconds
    from participants`);
  const [ex] = await db().execute<{ n: number }>(sql`select count(distinct e.participant_id)::int as n from participant_exclusions e join participants p on p.id = e.participant_id where p.cohort = 'MAIN' and e.decision = 'EXCLUDE'`);
  const [visits] = await db().execute<{ n: number }>(sql`select coalesce(sum(count),0)::int as n from visit_counters where page = 'landing'`);
  const [withdrawn] = await db().execute<{ n: number }>(sql`select count(*)::int as n from withdrawal_requests where cohort = 'MAIN'`);
  const [errs] = await db().execute<{ errors: number; turns: number }>(sql`
    select (select count(*) from technical_errors e join participants p on p.id = e.participant_id where p.cohort = 'MAIN')::int as errors,
           (select count(*) from conversation_messages m join experimental_sessions s on s.id = m.session_id join participants p on p.id = s.participant_id where p.cohort = 'MAIN' and m.role = 'assistant')::int as turns`);
  const quota = await quotaStatus();
  const f = funnel ?? {};
  const completed = Number(f.completed ?? 0);
  return {
    experiment: exp, visits: Number(visits?.n ?? 0), funnel: f, excluded: Number(ex?.n ?? 0), withdrawn: Number(withdrawn?.n ?? 0),
    validCompletions: completed - Number(ex?.n ?? 0),
    completionRate: Number(f.consented ?? 0) ? completed / Number(f.consented) : null,
    technicalFailureRate: Number(errs?.turns ?? 0) ? Number(errs?.errors ?? 0) / Number(errs!.turns) : null,
    quota,
  };
}

export async function recruitmentBySource() {
  return db().execute<{ source: string; started: number; consented: number; completed: number }>(sql`
    select source, count(*)::int as started, count(*) filter (where consented_at is not null)::int as consented,
           count(*) filter (where status = 'COMPLETED')::int as completed
    from participants where cohort = 'MAIN' group by source order by started desc`);
}

export async function dailyTrend(days = 30) {
  return db().execute<{ day: string; started: number; completed: number }>(sql`
    select to_char(d, 'YYYY-MM-DD') as day,
      (select count(*) from participants where cohort = 'MAIN' and created_at::date = d)::int as started,
      (select count(*) from participants where cohort = 'MAIN' and completed_at::date = d)::int as completed
    from generate_series((now() - make_interval(days => ${days - 1}))::date, now()::date, interval '1 day') d order by d`);
}

export async function attritionByStage(cohort = "MAIN") {
  return db().execute<{ stage: string; n: number }>(sql`
    select stage, count(*)::int as n from participants where cohort = ${cohort} and status in ('ACTIVE','ABANDONED') group by stage order by n desc`);
}

export async function distribution(column: "device_category" | "os_family" | "browser_family") {
  return db().execute<{ k: string; n: number }>(sql`select coalesce(${sql.raw(column)}, 'unknown') as k, count(*)::int as n from participants where cohort = 'MAIN' group by 1 order by 2 desc`);
}

/** Self-reported geography, with cells under 5 suppressed to limit re-identification risk. */
export async function geography() {
  const rows = await db().execute<{ k: string; n: number }>(sql`
    select coalesce(b.answers->>'country','unknown') || coalesce(' / ' || (b.answers->>'region'), '') as k, count(*)::int as n
    from baseline_responses b join participants p on p.id = b.participant_id where p.cohort = 'MAIN' group by 1 order by 2 desc`);
  let suppressed = 0;
  const shown = rows.filter((r) => { if (Number(r.n) < 5) { suppressed += Number(r.n); return false; } return true; });
  return { rows: shown, suppressed };
}

export async function allocationTable(cohort = "MAIN") {
  return db().execute<{ sequence: string; assigned: number; completed: number; active: number; withdrawn_or_abandoned: number }>(sql`
    select a.sequence, count(*)::int as assigned,
      count(*) filter (where p.status = 'COMPLETED')::int as completed,
      count(*) filter (where p.status = 'ACTIVE')::int as active,
      count(*) filter (where p.status not in ('COMPLETED','ACTIVE'))::int as withdrawn_or_abandoned
    from sequence_assignments a join participants p on p.id = a.participant_id
    where a.cohort = ${cohort} group by a.sequence order by a.sequence`);
}

export async function protocolView() {
  const exp = await getExperiment();
  const versions = await db().select().from(schema.configVersions).orderBy(desc(schema.configVersions.createdAt)).limit(20);
  const transitions = await db().select().from(schema.lifecycleTransitions).orderBy(desc(schema.lifecycleTransitions.createdAt)).limit(50);
  const deviations = await db().select().from(schema.protocolDeviations).orderBy(desc(schema.protocolDeviations.createdAt));
  return { exp, versions, transitions, deviations, approvals: await approvals(exp.activeConfigVersionId), approved: await configApproved(exp.activeConfigVersionId) };
}

export async function aiOps() {
  const quota = await quotaStatus();
  const [g] = await db().execute<Record<string, number>>(sql`
    select count(*) filter (where s.condition = 'G' and m.role = 'assistant')::int as g_responses,
           count(*) filter (where s.condition = 'G' and m.role = 'assistant' and m.error_class is not null)::int as g_errors,
           count(*) filter (where s.condition = 'G' and m.role = 'assistant' and m.retries > 0)::int as g_retried,
           coalesce(sum(m.grounding_dropped) filter (where s.condition = 'G'),0)::int as g_grounding_dropped,
           percentile_cont(0.5) within group (order by m.latency_ms) filter (where s.condition = 'G' and m.role='assistant' and m.error_class is null) as g_p50,
           percentile_cont(0.95) within group (order by m.latency_ms) filter (where s.condition = 'G' and m.role='assistant' and m.error_class is null) as g_p95,
           count(*) filter (where s.condition = 'T' and m.role = 'assistant')::int as t_responses,
           count(*) filter (where s.condition = 'T' and m.role = 'assistant' and m.intent = 'unknown')::int as t_unknown
    from conversation_messages m join experimental_sessions s on s.id = m.session_id`);
  const errors = await db().execute<{ area: string; error_class: string; n: number }>(sql`select area, error_class, count(*)::int as n from technical_errors group by 1,2 order by 3 desc limit 20`);
  const days = await db().execute(sql`select * from llm_quota_days order by day desc limit 14`);
  return { quota, g: g ?? {}, errors, days, config: { ...LLM_CONFIG, traditional: TRADITIONAL_VERSION } };
}

/** Behavioural metrics. Condition-level comparisons are returned ONLY when analysis is unlocked. */
export async function behaviour() {
  const exp = await getExperiment();
  const pooled = await db().execute(sql`
    select count(*)::int as sessions,
      avg(s.participant_message_count)::float as mean_messages,
      avg(case when sel.no_selection then 1 else 0 end)::float as no_selection_rate,
      avg(case when sel.was_recommended then 1 else 0 end)::float as chose_recommended_rate,
      avg(sel.price_inr)::float as mean_price,
      percentile_cont(0.5) within group (order by extract(epoch from s.decided_at - s.started_at)) as median_decision_seconds
    from experimental_sessions s join participants p on p.id = s.participant_id left join selections sel on sel.session_id = s.id
    where p.cohort = 'MAIN'`);
  if (!outcomesUnblinded(exp.lifecycleState)) return { blinded: true as const, pooled: pooled[0] };
  const byCondition = await db().execute(sql`
    select s.condition, count(*)::int as sessions, avg(s.participant_message_count)::float as mean_messages,
      avg(case when sel.no_selection then 1 else 0 end)::float as no_selection_rate,
      avg(case when sel.was_recommended then 1 else 0 end)::float as chose_recommended_rate,
      avg(sel.price_inr)::float as mean_price,
      percentile_cont(0.5) within group (order by extract(epoch from s.decided_at - s.started_at)) as median_decision_seconds
    from experimental_sessions s join participants p on p.id = s.participant_id left join selections sel on sel.session_id = s.id
    where p.cohort = 'MAIN' group by s.condition order by s.condition`);
  return { blinded: false as const, pooled: pooled[0], byCondition };
}
