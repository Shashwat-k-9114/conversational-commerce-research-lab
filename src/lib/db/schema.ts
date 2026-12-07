/**
 * Relational schema for the Conversational Commerce Research Lab.
 *
 * Design rules (see docs/ARCHITECTURE.md and docs/DATA_DICTIONARY.md):
 * - Research data is keyed only by a random pseudonymous participant UUID. No names, emails,
 *   phone numbers, IP addresses or precise locations are stored anywhere in this schema.
 * - Researcher identity lives in `researchers` and is never joined into research exports.
 * - Raw observation tables are append-only; a database trigger (migration 0001) blocks UPDATE and
 *   blocks DELETE except inside an audited withdrawal/purge transaction.
 * - Every participant row carries a `cohort` so pilot, internal-test and synthetic data can never
 *   enter the main dataset by accident.
 */
import {
  pgTable, text, integer, boolean, timestamp, jsonb, uuid, bigserial, smallint,
  uniqueIndex, index, primaryKey, date,
} from "drizzle-orm/pg-core";

const ts = (name: string) => timestamp(name, { withTimezone: true, mode: "date" });
const now = (name: string) => ts(name).notNull().defaultNow();

/* ------------------------------------------------------------------ experiment & governance */

export const experiments = pgTable("experiments", {
  id: text("id").primaryKey(), // e.g. "cc-lab-2027"
  title: text("title").notNull(),
  lifecycleState: text("lifecycle_state").notNull(), // see lib/lifecycle.ts
  activeConfigVersionId: text("active_config_version_id"),
  mainTarget: integer("main_target").notNull().default(100),
  mainHardCap: integer("main_hard_cap").notNull().default(110),
  pilotTarget: integer("pilot_target").notNull().default(12),
  enrolmentPaused: boolean("enrolment_paused").notNull().default(false),
  ethicsStatus: text("ethics_status").notNull().default("NOT_SUBMITTED"),
  ethicsReference: text("ethics_reference"),
  ethicsRecordedAt: ts("ethics_recorded_at"),
  ethicsRecordedBy: uuid("ethics_recorded_by"),
  preregistrationUrl: text("preregistration_url"),
  allocationSeedHash: text("allocation_seed_hash"), // SHA-256 of the secret seed, published at freeze
  updatedAt: now("updated_at"),
});

/** Frozen, hashed configuration bundles (protocol, consent, questionnaire, catalogue, assistants). */
export const configVersions = pgTable("config_versions", {
  id: text("id").primaryKey(), // e.g. "cfg-2026.12.1"
  experimentId: text("experiment_id").notNull().references(() => experiments.id),
  status: text("status").notNull(), // DRAFT | APPROVED | SUPERSEDED
  contentHash: text("content_hash").notNull(),
  content: jsonb("content").notNull(),
  approvedAt: ts("approved_at"),
  approvedBy: uuid("approved_by"),
  createdAt: now("created_at"),
});

export const lifecycleTransitions = pgTable("lifecycle_transitions", {
  id: bigserial("id", { mode: "number" }).primaryKey(),
  experimentId: text("experiment_id").notNull().references(() => experiments.id),
  fromState: text("from_state").notNull(),
  toState: text("to_state").notNull(),
  reason: text("reason").notNull(),
  researcherId: uuid("researcher_id"),
  createdAt: now("created_at"),
});

export const protocolDeviations = pgTable("protocol_deviations", {
  id: bigserial("id", { mode: "number" }).primaryKey(),
  experimentId: text("experiment_id").notNull().references(() => experiments.id),
  description: text("description").notNull(),
  impact: text("impact").notNull(),
  researcherId: uuid("researcher_id"),
  createdAt: now("created_at"),
});

/* ------------------------------------------------------------------ researchers */

export const researchers = pgTable("researchers", {
  id: uuid("id").primaryKey().defaultRandom(),
  email: text("email").notNull(),
  displayName: text("display_name").notNull(),
  passwordHash: text("password_hash"), // scrypt; null until the invite is redeemed
  passwordUpdatedAt: ts("password_updated_at"),
  disabled: boolean("disabled").notNull().default(false),
  failedLogins: integer("failed_logins").notNull().default(0),
  lockedUntil: ts("locked_until"),
  createdAt: now("created_at"),
}, (t) => [uniqueIndex("researchers_email_uq").on(t.email)]);

export const researcherInvites = pgTable("researcher_invites", {
  tokenHash: text("token_hash").primaryKey(),
  researcherId: uuid("researcher_id").notNull().references(() => researchers.id),
  expiresAt: ts("expires_at").notNull(),
  usedAt: ts("used_at"),
  createdAt: now("created_at"),
});

export const researcherSessions = pgTable("researcher_sessions", {
  tokenHash: text("token_hash").primaryKey(),
  researcherId: uuid("researcher_id").notNull().references(() => researchers.id),
  createdAt: now("created_at"),
  expiresAt: ts("expires_at").notNull(),
  lastSeenAt: now("last_seen_at"),
  revokedAt: ts("revoked_at"),
}, (t) => [index("researcher_sessions_researcher_idx").on(t.researcherId)]);

export const auditLog = pgTable("audit_log", {
  id: bigserial("id", { mode: "number" }).primaryKey(),
  researcherId: uuid("researcher_id"),
  action: text("action").notNull(),
  target: text("target"),
  detail: jsonb("detail"),
  createdAt: now("created_at"),
}, (t) => [index("audit_log_created_idx").on(t.createdAt)]);

/** Generic fixed-window rate limiter keyed by a hashed bucket (never a raw IP). */
export const rateLimits = pgTable("rate_limits", {
  bucket: text("bucket").notNull(),
  windowStart: ts("window_start").notNull(),
  count: integer("count").notNull().default(0),
}, (t) => [primaryKey({ columns: [t.bucket, t.windowStart] })]);

/* ------------------------------------------------------------------ recruitment */

export const recruitmentSources = pgTable("recruitment_sources", {
  code: text("code").primaryKey(), // e.g. "reddit", "surveycircle"
  label: text("label").notNull(),
  active: boolean("active").notNull().default(true),
  completionCode: text("completion_code"), // e.g. SurveyCircle code shown at the end
  createdAt: now("created_at"),
});

/** Privacy-preserving visit counter: one row per day x source x page, no per-visitor rows. */
export const visitCounters = pgTable("visit_counters", {
  day: date("day").notNull(),
  source: text("source").notNull(),
  page: text("page").notNull(),
  count: integer("count").notNull().default(0),
}, (t) => [primaryKey({ columns: [t.day, t.source, t.page] })]);

/* ------------------------------------------------------------------ participants */

export const participants = pgTable("participants", {
  id: uuid("id").primaryKey().defaultRandom(),
  experimentId: text("experiment_id").notNull().references(() => experiments.id),
  cohort: text("cohort").notNull(), // MAIN | PILOT | INTERNAL_TEST | SYNTHETIC
  configVersionId: text("config_version_id").notNull(),
  sessionTokenHash: text("session_token_hash").notNull(),
  withdrawalCodeHash: text("withdrawal_code_hash"),
  completionCode: text("completion_code"),
  source: text("source").notNull().default("direct"),
  campaign: text("campaign"),
  deviceCategory: text("device_category"),
  osFamily: text("os_family"),
  browserFamily: text("browser_family"),
  viewportCategory: text("viewport_category"),
  browserLanguage: text("browser_language"),
  utcOffsetBucket: text("utc_offset_bucket"),
  stage: text("stage").notNull(), // see lib/stages.ts
  status: text("status").notNull(), // ACTIVE | COMPLETED | WITHDRAWN | ABANDONED | INELIGIBLE | DECLINED
  createdAt: now("created_at"),
  consentedAt: ts("consented_at"),
  completedAt: ts("completed_at"),
  withdrawnAt: ts("withdrawn_at"),
  lastActiveAt: now("last_active_at"),
}, (t) => [
  uniqueIndex("participants_session_token_uq").on(t.sessionTokenHash),
  index("participants_cohort_status_idx").on(t.cohort, t.status),
  index("participants_created_idx").on(t.createdAt),
]);

export const eligibilityResponses = pgTable("eligibility_responses", {
  participantId: uuid("participant_id").primaryKey().references(() => participants.id, { onDelete: "cascade" }),
  isAdult: boolean("is_adult").notNull(),
  understandsEnglish: boolean("understands_english").notNull(),
  shoppedOnlineLast12m: boolean("shopped_online_last_12m").notNull(),
  previouslyParticipated: boolean("previously_participated").notNull(),
  eligible: boolean("eligible").notNull(),
  createdAt: now("created_at"),
});

export const consents = pgTable("consents", {
  id: bigserial("id", { mode: "number" }).primaryKey(),
  participantId: uuid("participant_id").notNull().references(() => participants.id, { onDelete: "cascade" }),
  consentVersion: text("consent_version").notNull(),
  decision: text("decision").notNull(), // AGREED | DECLINED
  acknowledgements: jsonb("acknowledgements").notNull(),
  optionalTranscriptRetention: boolean("optional_transcript_retention").notNull().default(false),
  createdAt: now("created_at"),
}, (t) => [index("consents_participant_idx").on(t.participantId)]);

export const baselineResponses = pgTable("baseline_responses", {
  participantId: uuid("participant_id").primaryKey().references(() => participants.id, { onDelete: "cascade" }),
  instrumentVersion: text("instrument_version").notNull(),
  answers: jsonb("answers").notNull(), // validated against the baseline schema
  createdAt: now("created_at"),
});

/* ------------------------------------------------------------------ randomisation */

/** Pre-generated, permuted-block allocation list. Slots are consumed in order per cohort. */
export const allocationSlots = pgTable("allocation_slots", {
  cohort: text("cohort").notNull(),
  slot: integer("slot").notNull(),
  block: integer("block").notNull(),
  sequence: text("sequence").notNull(), // A | B | C | D
  participantId: uuid("participant_id").references(() => participants.id, { onDelete: "set null" }),
  assignedAt: ts("assigned_at"),
}, (t) => [
  primaryKey({ columns: [t.cohort, t.slot] }),
  uniqueIndex("allocation_slots_participant_uq").on(t.participantId),
]);

export const sequenceAssignments = pgTable("sequence_assignments", {
  participantId: uuid("participant_id").primaryKey().references(() => participants.id, { onDelete: "cascade" }),
  cohort: text("cohort").notNull(),
  slot: integer("slot").notNull(),
  block: integer("block").notNull(),
  sequence: text("sequence").notNull(),
  firstCondition: text("first_condition").notNull(), // T | G
  firstTask: text("first_task").notNull(),
  secondCondition: text("second_condition").notNull(),
  secondTask: text("second_task").notNull(),
  assignedAt: now("assigned_at"),
});

/* ------------------------------------------------------------------ experimental sessions */

export const experimentalSessions = pgTable("experimental_sessions", {
  id: uuid("id").primaryKey().defaultRandom(),
  participantId: uuid("participant_id").notNull().references(() => participants.id, { onDelete: "cascade" }),
  period: smallint("period").notNull(), // 1 | 2
  condition: text("condition").notNull(), // T | G
  taskId: text("task_id").notNull(),
  assistantConfigId: text("assistant_config_id").notNull(),
  startedAt: now("started_at"),
  firstAssistantAt: ts("first_assistant_at"),
  firstRecommendationAt: ts("first_recommendation_at"),
  decidedAt: ts("decided_at"),
  questionnaireStartedAt: ts("questionnaire_started_at"),
  questionnaireCompletedAt: ts("questionnaire_completed_at"),
  participantMessageCount: integer("participant_message_count").notNull().default(0),
  assistantMessageCount: integer("assistant_message_count").notNull().default(0),
}, (t) => [uniqueIndex("experimental_sessions_participant_period_uq").on(t.participantId, t.period)]);

export const conversationMessages = pgTable("conversation_messages", {
  id: uuid("id").primaryKey().defaultRandom(),
  sessionId: uuid("session_id").notNull().references(() => experimentalSessions.id, { onDelete: "cascade" }),
  turn: integer("turn").notNull(),
  role: text("role").notNull(), // participant | assistant
  // Redacted text. Retained only when the participant opted in AND the approved config enables it;
  // otherwise null and only structured metrics remain.
  contentRedacted: text("content_redacted"),
  charCount: integer("char_count").notNull(),
  redactionCount: integer("redaction_count").notNull().default(0),
  intent: text("intent"), // traditional assistant classification
  requestedAt: ts("requested_at"),
  respondedAt: ts("responded_at"),
  latencyMs: integer("latency_ms"),
  provider: text("provider"),
  model: text("model"),
  promptVersion: text("prompt_version"),
  inferenceSettings: jsonb("inference_settings"),
  inputTokens: integer("input_tokens"),
  outputTokens: integer("output_tokens"),
  retries: integer("retries").notNull().default(0),
  errorClass: text("error_class"),
  groundingDropped: integer("grounding_dropped").notNull().default(0),
  idempotencyKey: text("idempotency_key").notNull(),
  createdAt: now("created_at"),
}, (t) => [
  uniqueIndex("conversation_messages_idem_uq").on(t.sessionId, t.idempotencyKey, t.role),
  index("conversation_messages_session_idx").on(t.sessionId, t.turn),
]);

export const recommendations = pgTable("recommendations", {
  id: bigserial("id", { mode: "number" }).primaryKey(),
  sessionId: uuid("session_id").notNull().references(() => experimentalSessions.id, { onDelete: "cascade" }),
  messageId: uuid("message_id").notNull().references(() => conversationMessages.id, { onDelete: "cascade" }),
  productId: text("product_id").notNull(),
  rank: smallint("rank").notNull(),
  createdAt: now("created_at"),
}, (t) => [index("recommendations_session_idx").on(t.sessionId)]);

export const selections = pgTable("selections", {
  sessionId: uuid("session_id").primaryKey().references(() => experimentalSessions.id, { onDelete: "cascade" }),
  productId: text("product_id"), // null = participant chose not to select
  noSelection: boolean("no_selection").notNull(),
  priceInr: integer("price_inr"),
  withinBudget: boolean("within_budget"),
  wasRecommended: boolean("was_recommended").notNull(),
  wasTopRecommendation: boolean("was_top_recommendation").notNull(),
  selectionChanges: integer("selection_changes").notNull().default(0),
  decidedAt: now("decided_at"),
});

/** Behavioural telemetry (append-only). Schema per event type lives in lib/events.ts. */
export const behaviouralEvents = pgTable("behavioural_events", {
  id: uuid("id").primaryKey().defaultRandom(),
  participantId: uuid("participant_id").notNull().references(() => participants.id, { onDelete: "cascade" }),
  sessionId: uuid("session_id").references(() => experimentalSessions.id, { onDelete: "cascade" }),
  experimentVersion: text("experiment_version").notNull(),
  condition: text("condition"),
  taskId: text("task_id"),
  sequence: text("sequence"),
  eventType: text("event_type").notNull(),
  eventSchemaVersion: smallint("event_schema_version").notNull(),
  origin: text("origin").notNull(), // CLIENT | SERVER
  serverTimestamp: now("server_timestamp"),
  clientTimestamp: ts("client_timestamp"),
  clientSequence: integer("client_sequence"),
  entityType: text("entity_type"),
  entityId: text("entity_id"),
  payload: jsonb("payload").notNull(),
  idempotencyKey: text("idempotency_key").notNull(),
}, (t) => [
  uniqueIndex("behavioural_events_idem_uq").on(t.participantId, t.idempotencyKey),
  index("behavioural_events_session_idx").on(t.sessionId, t.serverTimestamp),
  index("behavioural_events_type_idx").on(t.eventType),
]);

/* ------------------------------------------------------------------ questionnaires */

export const questionnaireResponses = pgTable("questionnaire_responses", {
  id: bigserial("id", { mode: "number" }).primaryKey(),
  participantId: uuid("participant_id").notNull().references(() => participants.id, { onDelete: "cascade" }),
  sessionId: uuid("session_id").references(() => experimentalSessions.id, { onDelete: "cascade" }),
  instrumentVersion: text("instrument_version").notNull(),
  block: text("block").notNull(), // POST_TASK | FINAL
  itemId: text("item_id").notNull(),
  value: integer("value"), // null = skipped (only for optional items)
  textValue: text("text_value"), // free text (redacted)
  presentationOrder: integer("presentation_order").notNull(),
  answeredAt: now("answered_at"),
}, (t) => [
  uniqueIndex("questionnaire_responses_uq").on(t.participantId, t.block, t.itemId, t.sessionId),
  index("questionnaire_responses_participant_idx").on(t.participantId),
]);

/* ------------------------------------------------------------------ quality, exclusion, withdrawal */

export const dataQualityFlags = pgTable("data_quality_flags", {
  id: bigserial("id", { mode: "number" }).primaryKey(),
  participantId: uuid("participant_id").notNull().references(() => participants.id, { onDelete: "cascade" }),
  rule: text("rule").notNull(),
  severity: text("severity").notNull(), // INFO | REVIEW | PREREGISTERED_EXCLUSION
  detail: jsonb("detail"),
  createdAt: now("created_at"),
}, (t) => [uniqueIndex("data_quality_flags_uq").on(t.participantId, t.rule)]);

export const participantExclusions = pgTable("participant_exclusions", {
  id: bigserial("id", { mode: "number" }).primaryKey(),
  participantId: uuid("participant_id").notNull().references(() => participants.id, { onDelete: "cascade" }),
  rule: text("rule").notNull(),
  decision: text("decision").notNull(), // EXCLUDE | RETAIN
  rationale: text("rationale").notNull(),
  researcherId: uuid("researcher_id").notNull(),
  createdAt: now("created_at"),
}, (t) => [index("participant_exclusions_participant_idx").on(t.participantId)]);

/** Kept after deletion so withdrawals are auditable; holds no research data. */
export const withdrawalRequests = pgTable("withdrawal_requests", {
  id: uuid("id").primaryKey().defaultRandom(),
  participantRef: text("participant_ref").notNull(), // SHA-256 of the participant id
  cohort: text("cohort").notNull(),
  stageAtWithdrawal: text("stage_at_withdrawal").notNull(),
  channel: text("channel").notNull(), // IN_STUDY | CODE
  requestedAt: now("requested_at"),
  processedAt: ts("processed_at"),
});

export const technicalErrors = pgTable("technical_errors", {
  id: bigserial("id", { mode: "number" }).primaryKey(),
  participantId: uuid("participant_id").references(() => participants.id, { onDelete: "cascade" }),
  sessionId: uuid("session_id"),
  area: text("area").notNull(), // LLM | DB | CLIENT | ASSISTANT | EXPORT
  errorClass: text("error_class").notNull(),
  detail: text("detail"),
  createdAt: now("created_at"),
}, (t) => [index("technical_errors_created_idx").on(t.createdAt)]);

/* ------------------------------------------------------------------ LLM quota */

export const llmQuotaDays = pgTable("llm_quota_days", {
  day: date("day").primaryKey(),
  requestLimit: integer("request_limit").notNull(),
  requestsUsed: integer("requests_used").notNull().default(0),
  requestsReserved: integer("requests_reserved").notNull().default(0),
  inputTokens: integer("input_tokens").notNull().default(0),
  outputTokens: integer("output_tokens").notNull().default(0),
  failures: integer("failures").notNull().default(0),
});

export const llmInflight = pgTable("llm_inflight", {
  id: uuid("id").primaryKey().defaultRandom(),
  startedAt: now("started_at"),
  expiresAt: ts("expires_at").notNull(),
});

/* ------------------------------------------------------------------ exports */

export const exportManifests = pgTable("export_manifests", {
  id: uuid("id").primaryKey().defaultRandom(),
  researcherId: uuid("researcher_id").notNull(),
  kind: text("kind").notNull(), // OPERATIONAL | BLINDED | FULL
  lifecycleState: text("lifecycle_state").notNull(),
  files: jsonb("files").notNull(), // [{name, sha256, rows}]
  createdAt: now("created_at"),
});

export const analysisRuns = pgTable("analysis_runs", {
  id: uuid("id").primaryKey().defaultRandom(),
  researcherId: uuid("researcher_id").notNull(),
  datasetSha256: text("dataset_sha256").notNull(),
  summary: jsonb("summary").notNull(),
  createdAt: now("created_at"),
});


/** Each researcher approves a configuration version individually; recruitment needs both. */
export const configApprovals = pgTable("config_approvals", {
  configVersionId: text("config_version_id").notNull().references(() => configVersions.id),
  researcherId: uuid("researcher_id").notNull().references(() => researchers.id),
  statement: text("statement").notNull(),
  createdAt: now("created_at"),
}, (t) => [primaryKey({ columns: [t.configVersionId, t.researcherId] })]);
