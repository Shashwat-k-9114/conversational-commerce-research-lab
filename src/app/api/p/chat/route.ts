import { z } from "zod";
import { json, problem, readJson } from "@/lib/server/security";
import { participantRoute } from "@/lib/server/route";
import { chat } from "@/lib/server/participant";
import { rateLimit } from "@/lib/server/ops";
import { INTERACTION_LIMITS } from "@/lib/assistants/types";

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
  if (!(await rateLimit(`chat:${p.id}`, 8, 60))) return problem(429, "SLOW_DOWN", "Please wait a moment before sending another message.");
  return json(await chat(p, parsed.data));
});
