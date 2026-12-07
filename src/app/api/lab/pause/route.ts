import { z } from "zod";
import { json, readJson } from "@/lib/server/security";
import { labRoute } from "@/lib/server/route";
import { setEnrolmentPaused } from "@/lib/server/lab";

export const POST = labRoute(async (req, r) => {
  const parsed = await readJson(req, z.object({ paused: z.boolean() }).strict(), 128);
  if (!parsed.ok) return parsed.res;
  await setEnrolmentPaused(r, parsed.data.paused);
  return json({ ok: true });
});
