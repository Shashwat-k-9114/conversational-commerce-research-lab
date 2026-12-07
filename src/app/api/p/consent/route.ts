import { z } from "zod";
import { json, readJson } from "@/lib/server/security";
import { participantRoute } from "@/lib/server/route";
import { recordConsent } from "@/lib/server/participant";

const body = z.object({
  decision: z.enum(["AGREED", "DECLINED"]),
  acknowledgements: z.record(z.string().max(40), z.boolean()).refine((o) => Object.keys(o).length <= 12),
  transcriptRetention: z.boolean(),
}).strict();

export const POST = participantRoute(async (req, p) => {
  const parsed = await readJson(req, body, 2048);
  if (!parsed.ok) return parsed.res;
  const r = await recordConsent(p, parsed.data);
  return json({ ok: true, withdrawalCode: r.withdrawalCode });
});
