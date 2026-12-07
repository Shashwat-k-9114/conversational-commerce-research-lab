/**
 * Versioned behavioural event taxonomy (schema v1). Client events are validated strictly; unknown
 * types or extra fields are rejected. Server events are emitted only by server code for state
 * changes that must be authoritative. Purposes are documented in docs/EVENT_TAXONOMY.md.
 */
import { z } from "zod";

export const EVENT_SCHEMA_VERSION = 1;

const pid = z.string().regex(/^[HS]\d{2}$/);
const pidList = z.array(pid).max(20);

export const CLIENT_EVENTS = {
  product_impression: z.object({ productIds: pidList, surface: z.enum(["list", "chat", "compare"]) }).strict(),
  product_detail_open: z.object({ productId: pid, from: z.enum(["list", "chat", "compare", "basket"]) }).strict(),
  product_detail_close: z.object({ productId: pid, dwellMs: z.number().int().min(0).max(3_600_000) }).strict(),
  search: z.object({ queryLength: z.number().int().min(0).max(200), results: z.number().int().min(0).max(50) }).strict(),
  filter_change: z.object({ filter: z.enum(["maxPrice", "feature"]), value: z.string().max(40) }).strict(),
  sort_change: z.object({ sort: z.enum(["recommended_order", "price_asc", "price_desc", "battery_desc"]) }).strict(),
  compare_add: z.object({ productId: pid }).strict(),
  compare_remove: z.object({ productId: pid }).strict(),
  compare_open: z.object({ productIds: pidList }).strict(),
  basket_add: z.object({ productId: pid }).strict(),
  basket_remove: z.object({ productId: pid }).strict(),
  recommendation_click: z.object({ productId: pid, rank: z.number().int().min(1).max(3), turn: z.number().int().min(0).max(100) }).strict(),
  chat_panel: z.object({ state: z.enum(["open", "closed"]) }).strict(),
  visibility: z.object({ state: z.enum(["hidden", "visible"]) }).strict(),
  page_view: z.object({ stage: z.string().max(32) }).strict(),
} as const;

export type ClientEventType = keyof typeof CLIENT_EVENTS;

export const SERVER_EVENTS = [
  "participant_created", "eligibility_submitted", "consent_recorded", "baseline_submitted", "sequence_assigned",
  "enrolment_waitlisted", "task_started", "participant_message", "assistant_message", "assistant_error",
  "recommendation_shown", "selection_final", "questionnaire_submitted", "study_completed", "withdrawn",
] as const;
export type ServerEventType = (typeof SERVER_EVENTS)[number];

export const clientEventSchema = z.object({
  type: z.enum(Object.keys(CLIENT_EVENTS) as [ClientEventType, ...ClientEventType[]]),
  idempotencyKey: z.string().uuid(),
  clientTimestamp: z.number().int().positive(),
  seq: z.number().int().min(0).max(100_000),
  payload: z.record(z.string(), z.unknown()),
}).strict();

export const eventBatchSchema = z.object({ events: z.array(clientEventSchema).min(1).max(50) }).strict();

export function validateClientEvent(e: z.infer<typeof clientEventSchema>) {
  const s = CLIENT_EVENTS[e.type];
  const r = s.safeParse(e.payload);
  return r.success ? { ok: true as const, payload: r.data as Record<string, unknown> } : { ok: false as const };
}

/** Purpose register (also rendered into EVENT_TAXONOMY.md). Every event must have one. */
export const EVENT_PURPOSE: Record<ClientEventType | ServerEventType, string> = {
  product_impression: "Recommendation/catalogue exposure: which products were visible (observed).",
  product_detail_open: "Information search depth: product inspections (observed).",
  product_detail_close: "Dwell time on a product's details (observed, elapsed).",
  search: "Search use; only query LENGTH is stored, never the text.",
  filter_change: "Filter use (observed).",
  sort_change: "Sort use (observed).",
  compare_add: "Comparison behaviour (observed).",
  compare_remove: "Comparison behaviour (observed).",
  compare_open: "Comparison behaviour, order of compared products (observed).",
  basket_add: "Provisional choice before the final decision (observed).",
  basket_remove: "Provisional choice changes (observed).",
  recommendation_click: "Engagement with assistant recommendation cards (observed).",
  chat_panel: "Assistant panel engagement on mobile (observed).",
  visibility: "Inactivity/away intervals to separate elapsed from active time.",
  page_view: "Stage reached, for attrition analysis.",
  participant_created: "Funnel: started eligibility.",
  eligibility_submitted: "Funnel: eligibility outcome.",
  consent_recorded: "Consent audit trail.",
  baseline_submitted: "Funnel.",
  sequence_assigned: "Randomisation audit trail.",
  enrolment_waitlisted: "Capacity control audit trail.",
  task_started: "Session timing (server-authoritative).",
  participant_message: "Conversation metrics (length/turn; text only if retention consented).",
  assistant_message: "Conversation metrics, latency, model metadata.",
  assistant_error: "Technical failure rates by condition.",
  recommendation_shown: "Recommendation exposure (server-authoritative).",
  selection_final: "Primary behavioural outcome (server-authoritative).",
  questionnaire_submitted: "Funnel + timing.",
  study_completed: "Funnel.",
  withdrawn: "Withdrawal audit (the participant's research data are then deleted).",
};
