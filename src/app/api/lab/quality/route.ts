import { json, readJson } from "@/lib/server/security";
import { labRoute } from "@/lib/server/route";
import { runQualityRules } from "@/lib/server/lab";
import { audit } from "@/lib/server/ops";
import { z } from "zod";

export const POST = labRoute(async (req, r) => {
  const parsed = await readJson(req, z.object({ run: z.literal(true) }).strict(), 128);
  if (!parsed.ok) return parsed.res;
  await runQualityRules();
  await audit(r.id, "QUALITY_RULES_RUN", null);
  return json({ ok: true });
});
