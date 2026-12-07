/**
 * Participant service. All state transitions are conditional UPDATEs inside transactions, so
 * refreshes, double-clicks, retries and concurrent tabs cannot skip, repeat or reorder stages.
 */
import { and, asc, eq, sql } from "drizzle-orm";
import { db, schema, type DB } from "@/lib/db";
import { env } from "@/lib/env";
import { findProduct, productsForTask, publicProduct, TASKS, CATALOGUE_VERSION, type TaskId } from "@/lib/catalogue";
import { SEQUENCE_PLAN, generateSlots, type Sequence } from "@/lib/randomisation";
import { publicEnrolmentCohort } from "@/lib/lifecycle";
import { respondTraditional, TRADITIONAL_VERSION } from "@/lib/assistants/traditional";
import { respondLlm, assertModeAllowed, LlmError, LLM_CONFIG } from "@/lib/assistants/llm";
import { redact } from "@/lib/assistants/redact";
import { INTERACTION_LIMITS, type AssistantReply, type ChatTurn } from "@/lib/assistants/types";
import { BASELINE_VERSION, FINAL_ITEMS, FINAL_VERSION, POST_TASK_VERSION, postTaskItems, validateAnswers, type Baseline } from "@/lib/questionnaire";
import { EVENT_SCHEMA_VERSION, type ServerEventType } from "@/lib/events";
import { acquireInflight, consumeLlmRequest, getExperiment, recordLlmUsage, releaseInflight, releaseReservation, reserveParticipantQuota, LLM_RESERVATION_PER_PARTICIPANT } from "./ops";
import { humanCode, randomToken, sha256, tokenHash } from "./security";
import { syncConfigVersion } from "./config";

type Tx = Parameters<Parameters<DB["transaction"]>[0]>[0];

export const STAGES = ["ELIGIBILITY", "CONSENT", "BASELINE", "WAITLIST", "TASK_1", "QUESTIONNAIRE_1", "TASK_2", "QUESTIONNAIRE_2", "FINAL", "COMPLETE"] as const;
export type Stage = (typeof STAGES)[number] | "INELIGIBLE" | "DECLINED" | "WITHDRAWN";
export type Cohort = "MAIN" | "PILOT" | "INTERNAL_TEST" | "SYNTHETIC";

export { CONSENT_VERSION } from "@/lib/consent";
import { CONSENT_VERSION } from "@/lib/consent";

export class StudyError extends Error {
  constructor(public status: number, public code: string, message: string) { super(message); }
}

export type Participant = typeof schema.participants.$inferSelect;

/* ------------------------------------------------------------------ helpers */

async function serverEvent(tx: Tx | DB, p: Pick<Participant, "id">, type: ServerEventType, payload: Record<string, unknown>,
  ctx: { sessionId?: string; condition?: string; taskId?: string; sequence?: string; entityType?: string; entityId?: string; key?: string } = {}) {
  await tx.insert(schema.behaviouralEvents).values({
    participantId: p.id, sessionId: ctx.sessionId ?? null, experimentVersion: CATALOGUE_VERSION,
    condition: ctx.condition ?? null, taskId: ctx.taskId ?? null, sequence: ctx.sequence ?? null,
    eventType: type, eventSchemaVersion: EVENT_SCHEMA_VERSION, origin: "SERVER",
    entityType: ctx.entityType ?? null, entityId: ctx.entityId ?? null, payload,
    idempotencyKey: `srv:${type}:${ctx.key ?? ctx.entityId ?? ctx.sessionId ?? "p"}`,
  }).onConflictDoNothing();
}

/** Move from `from` to `to` only if the participant is currently in `from`. Returns whether it moved. */
async function advance(tx: Tx, participantId: string, from: Stage, to: Stage, extra: Partial<Participant> = {}) {
  const r = await tx.update(schema.participants).set({ stage: to, lastActiveAt: new Date(), ...extra })
    .where(and(eq(schema.participants.id, participantId), eq(schema.participants.stage, from))).returning({ id: schema.participants.id });
  return r.length === 1;
}

export async function participantByToken(token: string | undefined): Promise<Participant | null> {
  if (!token || token.length < 20 || token.length > 100) return null;
  const [p] = await db().select().from(schema.participants).where(eq(schema.participants.sessionTokenHash, tokenHash(token)));
  return p ?? null;
}

/* ------------------------------------------------------------------ enrolment */

export interface StartInput {
  eligibility: { isAdult: boolean; understandsEnglish: boolean; shoppedOnlineLast12m: boolean; previouslyParticipated: boolean };
  device: { deviceCategory: string; osFamily: string; browserFamily: string; viewportCategory: string | null; browserLanguage: string | null; utcOffsetBucket: string | null };
  source: string;
  campaign: string | null;
  cohortOverride?: Cohort; // only from a verified researcher preview token or the test harness
}

/** Count MAIN participants who are either complete or still plausibly active, for capacity control. */
async function mainLoad(tx: Tx) {
  const [r] = await tx.execute<{ completed: number; active: number }>(sql`
    select count(*) filter (where status = 'COMPLETED')::int as completed,
           count(*) filter (where status = 'ACTIVE' and stage in ('TASK_1','QUESTIONNAIRE_1','TASK_2','QUESTIONNAIRE_2','FINAL') and last_active_at > now() - interval '45 minutes')::int as active
    from participants where cohort = 'MAIN'`);
  return { completed: Number(r?.completed ?? 0), active: Number(r?.active ?? 0) };
}

export async function startParticipant(input: StartInput): Promise<{ token: string; participant: Participant }> {
  let exp = await getExperiment();
  if (!exp.activeConfigVersionId) { await syncConfigVersion(); exp = await getExperiment(); }
  const cohort: Cohort | null = input.cohortOverride ?? publicEnrolmentCohort(exp.lifecycleState, exp.enrolmentPaused);
  if (!cohort) throw new StudyError(403, "ENROLMENT_CLOSED", "The study is not currently open to participants.");
  if (!exp.activeConfigVersionId) throw new StudyError(503, "NOT_CONFIGURED", "The study configuration has not been set up.");
  const e = input.eligibility;
  const eligible = e.isAdult && e.understandsEnglish && e.shoppedOnlineLast12m && !e.previouslyParticipated;
  const token = randomToken();
  const participant = await db().transaction(async (tx) => {
    if (cohort === "MAIN") {
      const load = await mainLoad(tx);
      if (load.completed >= exp.mainTarget || load.completed + load.active >= exp.mainHardCap) {
        throw new StudyError(403, "TARGET_REACHED", "The study has reached its participant target. Thank you for your interest.");
      }
    }
    const [p] = await tx.insert(schema.participants).values({
      experimentId: exp.id, cohort: cohort!, configVersionId: exp.activeConfigVersionId!, sessionTokenHash: tokenHash(token),
      source: input.source, campaign: input.campaign, ...input.device,
      stage: eligible ? "CONSENT" : "INELIGIBLE", status: eligible ? "ACTIVE" : "INELIGIBLE",
    }).returning();
    await tx.insert(schema.eligibilityResponses).values({ participantId: p!.id, ...e, eligible });
    await serverEvent(tx, p!, "participant_created", { cohort, source: input.source });
    await serverEvent(tx, p!, "eligibility_submitted", { eligible });
    return p!;
  });
  return { token, participant };
}

export async function recordConsent(p: Participant, input: { decision: "AGREED" | "DECLINED"; acknowledgements: Record<string, boolean>; transcriptRetention: boolean }) {
  if (p.stage !== "CONSENT") throw new StudyError(409, "WRONG_STAGE", "Consent has already been recorded.");
  const required = ["readInformation", "voluntary", "noPersonalInfoInChat", "aiProcessing", "dataUse", "adult"];
  if (input.decision === "AGREED" && !required.every((k) => input.acknowledgements[k] === true)) {
    throw new StudyError(422, "ACK_REQUIRED", "Please confirm each statement to take part.");
  }
  await db().transaction(async (tx) => {
    const moved = await advance(tx, p.id, "CONSENT", input.decision === "AGREED" ? "BASELINE" : "DECLINED",
      input.decision === "AGREED" ? { consentedAt: new Date() } : { status: "DECLINED" });
    if (!moved) throw new StudyError(409, "WRONG_STAGE", "Consent has already been recorded.");
    await tx.insert(schema.consents).values({
      participantId: p.id, consentVersion: CONSENT_VERSION, decision: input.decision,
      acknowledgements: input.acknowledgements, optionalTranscriptRetention: input.decision === "AGREED" && input.transcriptRetention,
    });
    await serverEvent(tx, p, "consent_recorded", { decision: input.decision, consentVersion: CONSENT_VERSION });
  });
  if (input.decision === "AGREED") {
    const withdrawalCode = humanCode(3);
    await db().update(schema.participants).set({ withdrawalCodeHash: sha256(withdrawalCode.replace(/-/g, "")) }).where(eq(schema.participants.id, p.id));
    return { withdrawalCode };
  }
  return { withdrawalCode: null };
}

/** Ensure enough allocation slots exist for a cohort (idempotent). */
async function ensureSlots(tx: Tx, cohort: Cohort, needed: number) {
  const [r] = await tx.execute<{ n: number }>(sql`select count(*)::int as n from allocation_slots where cohort = ${cohort}`);
  const have = Number(r?.n ?? 0);
  if (have >= needed) return;
  const add = Math.ceil((needed - have + 40) / 4) * 4;
  const slots = generateSlots(env().ALLOCATION_SEED, cohort, have, add);
  await tx.insert(schema.allocationSlots).values(slots.map((s) => ({ cohort, ...s }))).onConflictDoNothing();
}

/** Atomic, persistent assignment: takes the next unused slot of the cohort's permuted-block list. */
async function assign(tx: Tx, p: Participant) {
  const [existing] = await tx.select().from(schema.sequenceAssignments).where(eq(schema.sequenceAssignments.participantId, p.id));
  if (existing) return existing; // never reassign
  await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${"alloc:" + p.cohort}))`);
  await ensureSlots(tx, p.cohort as Cohort, 1);
  let [slot] = await tx.execute<{ slot: number; block: number; sequence: string }>(sql`
    select slot, block, sequence from allocation_slots where cohort = ${p.cohort} and assigned_at is null order by slot limit 1`);
  if (!slot) {
    const [c] = await tx.execute<{ n: number }>(sql`select count(*)::int as n from allocation_slots where cohort = ${p.cohort}`);
    await ensureSlots(tx, p.cohort as Cohort, Number(c?.n ?? 0) + 4);
    [slot] = await tx.execute<{ slot: number; block: number; sequence: string }>(sql`
      select slot, block, sequence from allocation_slots where cohort = ${p.cohort} and assigned_at is null order by slot limit 1`);
  }
  if (!slot) throw new Error("Allocation list exhausted");
  await tx.update(schema.allocationSlots).set({ participantId: p.id, assignedAt: new Date() })
    .where(and(eq(schema.allocationSlots.cohort, p.cohort), eq(schema.allocationSlots.slot, Number(slot.slot))));
  const plan = SEQUENCE_PLAN[slot.sequence as Sequence];
  const [a] = await tx.insert(schema.sequenceAssignments).values({
    participantId: p.id, cohort: p.cohort, slot: Number(slot.slot), block: Number(slot.block), sequence: slot.sequence,
    firstCondition: plan.first.condition, firstTask: plan.first.task, secondCondition: plan.second.condition, secondTask: plan.second.task,
  }).returning();
  await serverEvent(tx, p, "sequence_assigned", { slot: Number(slot.slot), block: Number(slot.block) }, { sequence: slot.sequence });
  return a!;
}

export async function submitBaseline(p: Participant, answers: Baseline) {
  if (p.stage !== "BASELINE" && p.stage !== "WAITLIST") throw new StudyError(409, "WRONG_STAGE", "Already submitted.");
  if (p.stage === "BASELINE") {
    await db().insert(schema.baselineResponses).values({ participantId: p.id, instrumentVersion: BASELINE_VERSION, answers }).onConflictDoNothing();
    await serverEvent(db(), p, "baseline_submitted", {});
  }
  return enterExperiment(p);
}

/** Assign + reserve LLM quota, or hold the participant on a waiting screen if today's capacity is used. */
export async function enterExperiment(p: Participant): Promise<{ stage: Stage }> {
  const needsQuota = p.cohort === "MAIN" || p.cohort === "PILOT" || (p.cohort === "INTERNAL_TEST" && env().LLM_MODE === "LIVE");
  return db().transaction(async (tx) => {
    const [cur] = await tx.select().from(schema.participants).where(eq(schema.participants.id, p.id)).for("update");
    if (!cur) throw new StudyError(404, "NOT_FOUND", "Not found");
    if (cur.stage !== "BASELINE" && cur.stage !== "WAITLIST") return { stage: cur.stage as Stage };
    if (needsQuota && !(await reserveParticipantQuota(tx))) {
      if (cur.stage === "BASELINE") {
        await advance(tx, p.id, "BASELINE", "WAITLIST");
        await serverEvent(tx, p, "enrolment_waitlisted", {});
      }
      return { stage: "WAITLIST" as Stage };
    }
    await assign(tx, cur);
    await advance(tx, p.id, cur.stage as Stage, "TASK_1");
    return { stage: "TASK_1" as Stage };
  });
}

/* ------------------------------------------------------------------ tasks */

export async function currentAssignment(p: Participant) {
  const [a] = await db().select().from(schema.sequenceAssignments).where(eq(schema.sequenceAssignments.participantId, p.id));
  return a ?? null;
}

function periodOf(stage: string): 1 | 2 | null {
  if (stage === "TASK_1" || stage === "QUESTIONNAIRE_1") return 1;
  if (stage === "TASK_2" || stage === "QUESTIONNAIRE_2") return 2;
  return null;
}

/** Idempotently open the experimental session for the current period. */
export async function ensureSession(p: Participant) {
  const period = periodOf(p.stage);
  if (!period) throw new StudyError(409, "WRONG_STAGE", "No task is active.");
  const a = await currentAssignment(p);
  if (!a) throw new StudyError(409, "NOT_ASSIGNED", "Not assigned.");
  const condition = period === 1 ? a.firstCondition : a.secondCondition;
  const taskId = (period === 1 ? a.firstTask : a.secondTask) as TaskId;
  const [existing] = await db().select().from(schema.experimentalSessions)
    .where(and(eq(schema.experimentalSessions.participantId, p.id), eq(schema.experimentalSessions.period, period)));
  if (existing) return { session: existing, assignment: a };
  const [created] = await db().insert(schema.experimentalSessions).values({
    participantId: p.id, period, condition, taskId,
    assistantConfigId: condition === "G" ? `${LLM_CONFIG.id}|${LLM_CONFIG.model}|${LLM_CONFIG.promptVersion}` : TRADITIONAL_VERSION,
  }).onConflictDoNothing().returning();
  const session = created ?? (await db().select().from(schema.experimentalSessions)
    .where(and(eq(schema.experimentalSessions.participantId, p.id), eq(schema.experimentalSessions.period, period))))[0]!;
  if (created) await serverEvent(db(), p, "task_started", { period }, { sessionId: session.id, condition, taskId, sequence: a.sequence });
  return { session, assignment: a };
}

export async function sessionHistory(sessionId: string): Promise<(ChatTurn & { turn: number; id: string })[]> {
  const msgs = await db().select().from(schema.conversationMessages).where(eq(schema.conversationMessages.sessionId, sessionId)).orderBy(asc(schema.conversationMessages.turn), asc(schema.conversationMessages.createdAt));
  const recs = await db().select().from(schema.recommendations).where(eq(schema.recommendations.sessionId, sessionId)).orderBy(asc(schema.recommendations.rank));
  // Server keeps a short-lived working copy of message text in memory only via the client; when
  // transcript retention is off, content is null and the client resubmits nothing. For assistant
  // context we therefore rely on the in-request `clientHistory` echo validated against counts.
  return msgs.map((m) => ({
    id: m.id, turn: m.turn, role: m.role as "participant" | "assistant", text: m.contentRedacted ?? "",
    productIds: recs.filter((r) => r.messageId === m.id).map((r) => r.productId),
  }));
}

export interface ChatInput { message: string; idempotencyKey: string; clientHistory: ChatTurn[] }

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function chat(p: Participant, input: ChatInput): Promise<{ reply: AssistantReply; turn: number; remaining: number; error?: string }> {
  const { session, assignment } = await ensureSession(p);
  if (session.decidedAt) throw new StudyError(409, "TASK_DECIDED", "You have already made your choice for this task.");
  const consent = (await db().select().from(schema.consents).where(eq(schema.consents.participantId, p.id)).orderBy(sql`id desc`).limit(1))[0];
  const retain = Boolean(consent?.optionalTranscriptRetention);

  // Idempotency: a retried request returns the stored assistant reply instead of a second call.
  const prior = await db().select().from(schema.conversationMessages)
    .where(and(eq(schema.conversationMessages.sessionId, session.id), eq(schema.conversationMessages.idempotencyKey, input.idempotencyKey)));
  const priorAssistant = prior.find((m) => m.role === "assistant");
  if (priorAssistant?.errorClass) throw new StudyError(409, "RETRY_WITH_NEW_KEY", "Please send the message again.");
  if (!priorAssistant && prior.length) throw new StudyError(409, "IN_PROGRESS", "Your previous message is still being answered.");
  if (priorAssistant) {
    const recs = await db().select().from(schema.recommendations).where(eq(schema.recommendations.messageId, priorAssistant.id)).orderBy(asc(schema.recommendations.rank));
    return { reply: { text: priorAssistant.contentRedacted ?? "", productIds: recs.map((r) => r.productId) }, turn: priorAssistant.turn, remaining: Math.max(0, INTERACTION_LIMITS.maxParticipantMessages - session.participantMessageCount) };
  }
  if (session.participantMessageCount >= INTERACTION_LIMITS.maxParticipantMessages) {
    throw new StudyError(429, "MESSAGE_LIMIT", "You have reached the message limit for this task. You can still browse and make your choice.");
  }
  const red = redact(input.message.slice(0, INTERACTION_LIMITS.maxMessageChars));
  if (!red.text) throw new StudyError(422, "EMPTY", "Please type a message.");

  // Context is this session's history only. The client echoes it (the server may not retain text);
  // it is re-redacted and truncated so a tampered echo cannot smuggle personal data or huge prompts.
  const history: ChatTurn[] = input.clientHistory.slice(-INTERACTION_LIMITS.historyTurnsForContext).map((t) => ({
    role: t.role, text: redact(t.text.slice(0, 1200)).text,
    productIds: (t.productIds ?? []).filter((id) => productsForTask(session.taskId as TaskId).some((pp) => pp.id === id)).slice(0, 3),
  }));

  const turn = session.participantMessageCount + 1;
  const requestedAt = new Date();
  const [pm] = await db().insert(schema.conversationMessages).values({
    sessionId: session.id, turn, role: "participant", contentRedacted: retain ? red.text : null, charCount: red.text.length,
    redactionCount: red.count, idempotencyKey: input.idempotencyKey, requestedAt,
  }).onConflictDoNothing().returning();
  if (!pm) throw new StudyError(409, "DUPLICATE", "That message is already being processed.");
  await db().update(schema.experimentalSessions).set({ participantMessageCount: sql`${schema.experimentalSessions.participantMessageCount} + 1` }).where(eq(schema.experimentalSessions.id, session.id));
  await serverEvent(db(), p, "participant_message", { turn, chars: red.text.length, redactions: red.count }, { sessionId: session.id, condition: session.condition, taskId: session.taskId, sequence: assignment.sequence, entityType: "message", entityId: pm.id });

  let reply: AssistantReply;
  let errorClass: string | null = null;
  const t0 = Date.now();
  try {
    if (session.condition === "T") {
      reply = respondTraditional({ taskId: session.taskId as TaskId, history, message: red.text });
      // Comparability: pad the instant rule-based reply to a typical generation latency so response
      // speed is not a trivial cue to condition. Documented in docs/LLM_CONFIGURATION.md.
      const target = env().TRADITIONAL_DELAY_MS + Math.min(1200, reply.text.length * 3);
      const elapsed = Date.now() - t0;
      if (elapsed < target) await sleep(target - elapsed);
      reply.meta = { provider: "local", model: TRADITIONAL_VERSION, promptVersion: TRADITIONAL_VERSION, retries: 0, groundingDropped: 0 };
    } else {
      const mode = env().LLM_MODE;
      assertModeAllowed(mode, p.cohort);
      if (mode === "LIVE" && !(await consumeLlmRequest())) throw new LlmError("QUOTA", "Daily inference capacity reached");
      const slot = mode === "LIVE" ? await acquireInflight() : "fixture";
      if (!slot) throw new LlmError("RATE_LIMITED", "Too many simultaneous requests");
      try {
        reply = await respondLlm({ taskId: session.taskId as TaskId, history, message: red.text }, mode);
      } finally {
        if (slot !== "fixture") await releaseInflight(slot);
      }
      if (mode === "LIVE") await recordLlmUsage(reply.meta?.inputTokens ?? 0, reply.meta?.outputTokens ?? 0, false);
    }
  } catch (e) {
    errorClass = e instanceof LlmError ? e.errorClass : "ASSISTANT_EXCEPTION";
    if (session.condition === "G" && env().LLM_MODE === "LIVE") await recordLlmUsage(0, 0, true).catch(() => {});
    await db().insert(schema.technicalErrors).values({ participantId: p.id, sessionId: session.id, area: session.condition === "G" ? "LLM" : "ASSISTANT", errorClass, detail: (e as Error).message.slice(0, 300) });
    await serverEvent(db(), p, "assistant_error", { errorClass, turn }, { sessionId: session.id, condition: session.condition, taskId: session.taskId, key: `${pm.id}` });
    // Refund the participant's turn so a technical failure does not cost them a message.
    // Keep the participant's message and record a failed assistant turn (append-only). The turn is
    // refunded so a technical failure does not cost the participant one of their messages.
    await db().insert(schema.conversationMessages).values({
      sessionId: session.id, turn, role: "assistant", contentRedacted: null, charCount: 0, requestedAt, respondedAt: new Date(),
      latencyMs: Date.now() - requestedAt.getTime(), provider: session.condition === "G" ? LLM_CONFIG.provider : "local",
      model: session.condition === "G" ? LLM_CONFIG.model : TRADITIONAL_VERSION, errorClass, idempotencyKey: input.idempotencyKey,
    }).onConflictDoNothing();
    await db().update(schema.experimentalSessions).set({ participantMessageCount: sql`greatest(${schema.experimentalSessions.participantMessageCount} - 1, 0)` }).where(eq(schema.experimentalSessions.id, session.id));
    return {
      reply: { text: "", productIds: [] }, turn, remaining: INTERACTION_LIMITS.maxParticipantMessages - session.participantMessageCount,
      error: "The assistant could not answer just now. Please try sending your message again.",
    };
  }
  const respondedAt = new Date();
  const [am] = await db().insert(schema.conversationMessages).values({
    sessionId: session.id, turn, role: "assistant", contentRedacted: retain ? reply.text : null, charCount: reply.text.length,
    intent: reply.intent ?? null, requestedAt, respondedAt, latencyMs: respondedAt.getTime() - requestedAt.getTime(),
    provider: reply.meta?.provider ?? null, model: reply.meta?.model ?? null, promptVersion: reply.meta?.promptVersion ?? null,
    inferenceSettings: (reply.meta?.settings ?? null) as object | null, inputTokens: reply.meta?.inputTokens ?? null, outputTokens: reply.meta?.outputTokens ?? null,
    retries: reply.meta?.retries ?? 0, groundingDropped: reply.meta?.groundingDropped ?? 0, idempotencyKey: input.idempotencyKey,
  }).returning();
  if (reply.productIds.length) {
    await db().insert(schema.recommendations).values(reply.productIds.map((productId, i) => ({ sessionId: session.id, messageId: am!.id, productId, rank: i + 1 })));
  }
  await db().update(schema.experimentalSessions).set({
    assistantMessageCount: sql`${schema.experimentalSessions.assistantMessageCount} + 1`,
    firstAssistantAt: session.firstAssistantAt ?? respondedAt,
    firstRecommendationAt: session.firstRecommendationAt ?? (reply.productIds.length ? respondedAt : null),
  }).where(eq(schema.experimentalSessions.id, session.id));
  await serverEvent(db(), p, "assistant_message", { turn, chars: reply.text.length, latencyMs: am!.latencyMs, recommended: reply.productIds },
    { sessionId: session.id, condition: session.condition, taskId: session.taskId, sequence: assignment.sequence, entityType: "message", entityId: am!.id });
  if (reply.productIds.length) await serverEvent(db(), p, "recommendation_shown", { productIds: reply.productIds, turn }, { sessionId: session.id, condition: session.condition, taskId: session.taskId, key: `rec:${am!.id}` });
  await db().update(schema.participants).set({ lastActiveAt: new Date() }).where(eq(schema.participants.id, p.id));
  return { reply: { text: reply.text, productIds: reply.productIds }, turn, remaining: INTERACTION_LIMITS.maxParticipantMessages - turn };
}

/** Final task decision (a product or an explicit "no selection"). Server-authoritative and once-only. */
export async function select(p: Participant, input: { productId: string | null; selectionChanges: number }) {
  const { session, assignment } = await ensureSession(p);
  const period = periodOf(p.stage)!;
  const taskId = session.taskId as TaskId;
  const product = input.productId ? findProduct(input.productId) : null;
  if (input.productId && (!product || product.taskId !== taskId)) throw new StudyError(422, "BAD_PRODUCT", "Unknown product.");
  const recs = await db().select().from(schema.recommendations).where(eq(schema.recommendations.sessionId, session.id));
  const recommended = product ? recs.some((r) => r.productId === product.id) : false;
  const top = product ? recs.some((r) => r.productId === product.id && r.rank === 1) : false;
  const from: Stage = period === 1 ? "TASK_1" : "TASK_2";
  const to: Stage = period === 1 ? "QUESTIONNAIRE_1" : "QUESTIONNAIRE_2";
  await db().transaction(async (tx) => {
    const inserted = await tx.insert(schema.selections).values({
      sessionId: session.id, productId: product?.id ?? null, noSelection: !product, priceInr: product?.priceInr ?? null,
      withinBudget: product ? product.priceInr <= TASKS[taskId].budgetInr : null, wasRecommended: recommended, wasTopRecommendation: top,
      selectionChanges: Math.min(Math.max(input.selectionChanges, 0), 200),
    }).onConflictDoNothing().returning();
    if (!inserted.length) return; // already decided (double submit) — idempotent
    await tx.update(schema.experimentalSessions).set({ decidedAt: new Date(), questionnaireStartedAt: new Date() }).where(eq(schema.experimentalSessions.id, session.id));
    await advance(tx, p.id, from, to);
    await serverEvent(tx, p, "selection_final", { productId: product?.id ?? null, noSelection: !product, wasRecommended: recommended, priceInr: product?.priceInr ?? null },
      { sessionId: session.id, condition: session.condition, taskId, sequence: assignment.sequence, entityType: "selection", entityId: session.id });
  });
}

export async function questionnaireFor(p: Participant) {
  const period = periodOf(p.stage);
  if (p.stage === "FINAL") return { block: "FINAL" as const, version: FINAL_VERSION, items: FINAL_ITEMS };
  if (!period || !p.stage.startsWith("QUESTIONNAIRE")) throw new StudyError(409, "WRONG_STAGE", "No questionnaire is active.");
  const { session } = await ensureSession(p);
  const [sel] = await db().select().from(schema.selections).where(eq(schema.selections.sessionId, session.id));
  return { block: "POST_TASK" as const, version: POST_TASK_VERSION, items: postTaskItems(period, Boolean(sel && !sel.noSelection)), sessionId: session.id };
}

export async function submitQuestionnaire(p: Participant, answers: Record<string, unknown>) {
  const q = await questionnaireFor(p);
  const v = validateAnswers(q.items, answers);
  if (!v.ok) throw new StudyError(422, "INVALID_ANSWERS", v.error);
  const sessionId = "sessionId" in q ? q.sessionId : null;
  const from = p.stage as Stage;
  const to: Stage = from === "QUESTIONNAIRE_1" ? "TASK_2" : from === "QUESTIONNAIRE_2" ? "FINAL" : "COMPLETE";
  let completionCode: string | null = null;
  await db().transaction(async (tx) => {
    const rows = q.items.map((item, i) => {
      const val = v.values[item.id];
      return {
        participantId: p.id, sessionId, instrumentVersion: q.version, block: q.block, itemId: item.id,
        value: typeof val === "number" ? val : null,
        textValue: typeof val === "string" ? redact(val).text : null,
        presentationOrder: i + 1,
      };
    });
    const ins = await tx.insert(schema.questionnaireResponses).values(rows).onConflictDoNothing().returning({ id: schema.questionnaireResponses.id });
    if (!ins.length) return; // duplicate submission
    if (sessionId) await tx.update(schema.experimentalSessions).set({ questionnaireCompletedAt: new Date() }).where(eq(schema.experimentalSessions.id, sessionId));
    if (to === "COMPLETE") {
      const [src] = await tx.select().from(schema.recruitmentSources).where(eq(schema.recruitmentSources.code, p.source));
      completionCode = src?.completionCode ?? null;
      if (!(await advance(tx, p.id, from, to, { status: "COMPLETED", completedAt: new Date(), completionCode }))) throw new StudyError(409, "WRONG_STAGE", "Already submitted.");
      await serverEvent(tx, p, "study_completed", {});
    } else if (!(await advance(tx, p.id, from, to))) {
      throw new StudyError(409, "WRONG_STAGE", "Already submitted."); // rolls back the duplicate insert
    }
    await serverEvent(tx, p, "questionnaire_submitted", { block: q.block, items: rows.length }, { sessionId: sessionId ?? undefined, key: `${q.block}:${sessionId ?? "final"}` });
  });
  if (to === "COMPLETE") {
    const used = await db().execute<{ n: number }>(sql`select count(*)::int as n from conversation_messages m join experimental_sessions s on s.id = m.session_id where s.participant_id = ${p.id} and s.condition = 'G' and m.role = 'assistant'`);
    await releaseReservation(Math.max(0, LLM_RESERVATION_PER_PARTICIPANT - Number(used[0]?.n ?? 0)));
  }
  return { stage: to };
}

/* ------------------------------------------------------------------ withdrawal */

/**
 * Withdrawal deletes all of the participant's research data (cascade) and keeps only a
 * non-identifying audit record. The DB trigger permits these deletes only inside this transaction.
 */
export async function withdraw(participantId: string, channel: "IN_STUDY" | "CODE") {
  return db().transaction(async (tx) => {
    const [p] = await tx.select().from(schema.participants).where(eq(schema.participants.id, participantId)).for("update");
    if (!p) return false;
    await tx.execute(sql`select set_config('cclab.withdrawal_processing', 'on', true)`);
    await tx.insert(schema.withdrawalRequests).values({ participantRef: sha256(p.id), cohort: p.cohort, stageAtWithdrawal: p.stage, channel, processedAt: new Date() });
    await tx.delete(schema.participants).where(eq(schema.participants.id, p.id));
    return true;
  });
}

export async function withdrawByCode(code: string) {
  const norm = code.toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (norm.length !== 12) return false;
  const [p] = await db().select({ id: schema.participants.id }).from(schema.participants).where(eq(schema.participants.withdrawalCodeHash, sha256(norm)));
  if (!p) return false;
  return withdraw(p.id, "CODE");
}

/* ------------------------------------------------------------------ public state for the client */

export async function publicState(p: Participant) {
  const base = { stage: p.stage as Stage, status: p.status, cohort: p.cohort === "MAIN" ? undefined : p.cohort };
  if (p.stage === "COMPLETE") return { ...base, completionCode: p.completionCode };
  if (p.stage === "FINAL") return { ...base, questionnaire: { block: "FINAL" as const, version: FINAL_VERSION, items: FINAL_ITEMS } };
  const period = periodOf(p.stage);
  if (!period) return base;
  const { session } = await ensureSession(p);
  const taskId = session.taskId as TaskId;
  const task = TASKS[taskId];
  if (p.stage.startsWith("TASK")) {
    return {
      ...base, period,
      task: { id: task.id, category: task.category, categoryPlural: task.categoryPlural, brief: task.brief, needs: task.needs, budgetInr: task.budgetInr },
      products: productsForTask(taskId).map((x) => ({ ...publicProduct(x), art: x.art })),
      limits: { ...INTERACTION_LIMITS, remaining: INTERACTION_LIMITS.maxParticipantMessages - session.participantMessageCount },
      // Turns already exchanged (structure only; text is re-hydrated from the client's local copy).
      turns: session.participantMessageCount,
    };
  }
  const q = await questionnaireFor(p);
  return { ...base, period, questionnaire: { block: q.block, version: q.version, items: q.items }, category: task.categoryPlural };
}
