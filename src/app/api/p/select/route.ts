import { z } from "zod";
import { json, readJson } from "@/lib/server/security";
import { participantRoute } from "@/lib/server/route";
import { select } from "@/lib/server/participant";

const body = z.object({ productId: z.string().regex(/^[HS]\d{2}$/).nullable(), selectionChanges: z.number().int().min(0).max(500) }).strict();
export const POST = participantRoute(async (req, p) => {
  const parsed = await readJson(req, body, 512);
  if (!parsed.ok) return parsed.res;
  await select(p, parsed.data);
  return json({ ok: true });
});
