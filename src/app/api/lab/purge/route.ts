import { z } from "zod";
import { json, readJson } from "@/lib/server/security";
import { labRoute } from "@/lib/server/route";
import { purgeTestData } from "@/lib/server/lab";

export const POST = labRoute(async (req, r) => {
  const parsed = await readJson(req, z.object({ confirm: z.literal("DELETE TEST DATA") }).strict(), 128);
  if (!parsed.ok) return parsed.res;
  return json({ deleted: await purgeTestData(r) });
});
