import { json, readJson } from "@/lib/server/security";
import { revokeAllSessions } from "@/lib/server/auth";
import { labRoute } from "@/lib/server/route";
import { audit } from "@/lib/server/ops";
import { z } from "zod";

/** Revoke all of this researcher's other sessions. */
export const POST = labRoute(async (req, r) => {
  const parsed = await readJson(req, z.object({ revokeOthers: z.literal(true) }).strict(), 128);
  if (!parsed.ok) return parsed.res;
  await revokeAllSessions(r.id, true);
  await audit(r.id, "SESSIONS_REVOKED", null);
  return json({ ok: true });
});
