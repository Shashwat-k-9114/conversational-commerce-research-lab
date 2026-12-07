import { z } from "zod";
import { json, readJson } from "@/lib/server/security";
import { labRoute } from "@/lib/server/route";
import { recordEthics, ETHICS_STATUSES } from "@/lib/server/lab";

export const POST = labRoute(async (req, r) => {
  const parsed = await readJson(req, z.object({ status: z.enum(ETHICS_STATUSES), reference: z.string().max(300), attest: z.literal(true) }).strict(), 1024);
  if (!parsed.ok) return parsed.res;
  await recordEthics(r, parsed.data.status, parsed.data.reference);
  return json({ ok: true });
});
