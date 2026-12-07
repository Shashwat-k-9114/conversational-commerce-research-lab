import { z } from "zod";
import { json, readJson } from "@/lib/server/security";
import { labRoute } from "@/lib/server/route";
import { addDeviation } from "@/lib/server/lab";

export const POST = labRoute(async (req, r) => {
  const parsed = await readJson(req, z.object({ description: z.string().min(10).max(2000), impact: z.string().min(3).max(1000) }).strict(), 4096);
  if (!parsed.ok) return parsed.res;
  await addDeviation(r, parsed.data.description, parsed.data.impact);
  return json({ ok: true });
});
