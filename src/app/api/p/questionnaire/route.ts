import { z } from "zod";
import { json, readJson } from "@/lib/server/security";
import { participantRoute } from "@/lib/server/route";
import { submitQuestionnaire } from "@/lib/server/participant";

const body = z.object({ answers: z.record(z.string().max(20), z.union([z.number().int(), z.string().max(600), z.null()])) }).strict();
export const POST = participantRoute(async (req, p) => {
  const parsed = await readJson(req, body, 8192);
  if (!parsed.ok) return parsed.res;
  return json(await submitQuestionnaire(p, parsed.data.answers));
});
