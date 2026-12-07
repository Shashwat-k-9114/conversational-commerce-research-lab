import { json, problem, readJson } from "@/lib/server/security";
import { participantRoute } from "@/lib/server/route";
import { eventBatchSchema, validateClientEvent, EVENT_SCHEMA_VERSION } from "@/lib/events";
import { rateLimit } from "@/lib/server/ops";
import { db, schema } from "@/lib/db";
import { and, eq } from "drizzle-orm";
import { CATALOGUE_VERSION } from "@/lib/catalogue";

const ACTIVE = new Set(["TASK_1", "TASK_2", "QUESTIONNAIRE_1", "QUESTIONNAIRE_2", "FINAL", "BASELINE", "CONSENT", "WAITLIST"]);

export const POST = participantRoute(async (req, p) => {
  const parsed = await readJson(req, eventBatchSchema, 64_000);
  if (!parsed.ok) return parsed.res;
  if (!ACTIVE.has(p.stage)) return json({ accepted: 0, rejected: parsed.data.events.length });
  if (!(await rateLimit(`events:${p.id}`, 60, 60))) return problem(429, "SLOW_DOWN", "Too many events");
  // Attach session context server-side; the client cannot choose condition/task/session.
  const period = p.stage.endsWith("_1") ? 1 : p.stage.endsWith("_2") ? 2 : null;
  const [session] = period ? await db().select().from(schema.experimentalSessions).where(and(eq(schema.experimentalSessions.participantId, p.id), eq(schema.experimentalSessions.period, period))) : [];
  const [assignment] = await db().select().from(schema.sequenceAssignments).where(eq(schema.sequenceAssignments.participantId, p.id));
  const rows = [];
  let rejected = 0;
  const now = Date.now();
  for (const e of parsed.data.events) {
    const v = validateClientEvent(e);
    const plausibleClock = Math.abs(e.clientTimestamp - now) < 1000 * 60 * 60 * 24;
    if (!v.ok || JSON.stringify(v.payload).length > 2000) { rejected++; continue; }
    rows.push({
      participantId: p.id, sessionId: session?.id ?? null, experimentVersion: CATALOGUE_VERSION, condition: session?.condition ?? null,
      taskId: session?.taskId ?? null, sequence: assignment?.sequence ?? null, eventType: e.type, eventSchemaVersion: EVENT_SCHEMA_VERSION,
      origin: "CLIENT", clientTimestamp: plausibleClock ? new Date(e.clientTimestamp) : null, clientSequence: e.seq,
      entityType: "productId" in v.payload ? "product" : null, entityId: typeof v.payload.productId === "string" ? v.payload.productId : null,
      payload: v.payload, idempotencyKey: e.idempotencyKey,
    });
  }
  const inserted = rows.length ? await db().insert(schema.behaviouralEvents).values(rows).onConflictDoNothing().returning({ id: schema.behaviouralEvents.id }) : [];
  return json({ accepted: inserted.length, duplicates: rows.length - inserted.length, rejected });
});
