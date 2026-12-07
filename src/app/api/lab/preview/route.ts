import { z } from "zod";
import { json, readJson, randomToken } from "@/lib/server/security";
import { labRoute } from "@/lib/server/route";
import { signPreview } from "@/lib/server/lab";
import { audit } from "@/lib/server/ops";

/** Researcher preview link: enrols into the INTERNAL_TEST cohort (never analysed) for 24 hours. */
export const POST = labRoute(async (req, r) => {
  const parsed = await readJson(req, z.object({ hours: z.number().int().min(1).max(72) }).strict(), 128);
  if (!parsed.ok) return parsed.res;
  const expires = Date.now() + parsed.data.hours * 3600_000;
  await audit(r.id, "PREVIEW_LINK_CREATED", null, { hours: parsed.data.hours });
  return json({ path: `/study?preview=${encodeURIComponent(signPreview(expires, randomToken(9)))}`, expiresAt: new Date(expires).toISOString() });
});
