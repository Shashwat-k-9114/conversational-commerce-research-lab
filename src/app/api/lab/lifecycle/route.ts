import { z } from "zod";
import { json, readJson } from "@/lib/server/security";
import { labRoute } from "@/lib/server/route";
import { transition } from "@/lib/server/lab";
import { STATES } from "@/lib/lifecycle";

export const POST = labRoute(async (req, r) => {
  const parsed = await readJson(req, z.object({ to: z.enum(STATES), reason: z.string().max(500) }).strict(), 1024);
  if (!parsed.ok) return parsed.res;
  await transition(r, parsed.data.to, parsed.data.reason);
  return json({ ok: true });
});
