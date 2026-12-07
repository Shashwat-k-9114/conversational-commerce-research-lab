import { z } from "zod";
import { json, readJson } from "@/lib/server/security";
import { labRoute } from "@/lib/server/route";
import { decideExclusion } from "@/lib/server/lab";

export const POST = labRoute(async (req, r) => {
  const parsed = await readJson(req, z.object({ participantId: z.string().uuid(), rule: z.string().max(40), decision: z.enum(["EXCLUDE", "RETAIN"]), rationale: z.string().max(1000) }).strict(), 2048);
  if (!parsed.ok) return parsed.res;
  await decideExclusion(r, parsed.data.participantId, parsed.data.rule, parsed.data.decision, parsed.data.rationale);
  return json({ ok: true });
});
