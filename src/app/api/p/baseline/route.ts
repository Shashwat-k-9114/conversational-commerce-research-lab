import { json, readJson } from "@/lib/server/security";
import { participantRoute } from "@/lib/server/route";
import { submitBaseline, enterExperiment } from "@/lib/server/participant";
import { baselineSchema } from "@/lib/questionnaire";
import { z } from "zod";

export const POST = participantRoute(async (req, p) => {
  if (p.stage === "WAITLIST") {
    const parsed = await readJson(req, z.object({ retry: z.literal(true) }).strict(), 256);
    if (!parsed.ok) return parsed.res;
    return json(await enterExperiment(p));
  }
  const parsed = await readJson(req, baselineSchema, 2048);
  if (!parsed.ok) return parsed.res;
  return json(await submitBaseline(p, parsed.data));
});
