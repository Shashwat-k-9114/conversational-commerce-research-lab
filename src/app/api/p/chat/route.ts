import { z } from "zod";
import { json, problem, readJson } from "@/lib/server/security";
import { participantRoute } from "@/lib/server/route";
import { chat } from "@/lib/server/participant";
import { rateLimit } from "@/lib/server/ops";
import { INTERACTION_LIMITS } from "@/lib/assistants/types";
import { sql } from "drizzle-orm";
import { db } from "@/lib/db";

export const maxDuration = 30;

const turn = z.object({ role: z.enum(["participant", "assistant"]), text: z.string().max(1500), productIds: z.array(z.string().max(4)).max(3).optional() }).strict();
const body = z.object({
  message: z.string().min(1).max(INTERACTION_LIMITS.maxMessageChars),
  idempotencyKey: z.string().uuid(),
  clientHistory: z.array(turn).max(30),
}).strict();

export const POST = participantRoute(async (req, p) => {
  const parsed = await readJson(req, body, 40_000);
  if (!parsed.ok) return parsed.res;
  // A retry of a message already received (same idempotency key, e.g. a flaky mobile connection) is
  // answered from the stored reply and must not count against the per-participant rate limit.
  const replay = await db().execute(sql`select 1 from conversation_messages m join experimental_sessions s on s.id = m.session_id
    where s.participant_id = ${p.id} and m.idempotency_key = ${parsed.data.idempotencyKey} limit 1`);
  if (!replay.length && !(await rateLimit(`chat:${p.id}`, 8, 60))) return problem(429, "SLOW_DOWN", "Please wait a moment before sending another message.");
  return json(await chat(p, parsed.data));
});
