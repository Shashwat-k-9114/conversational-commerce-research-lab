import { z } from "zod";
import { json, readJson } from "@/lib/server/security";
import { labRoute } from "@/lib/server/route";
import { setTargets } from "@/lib/server/lab";

export const POST = labRoute(async (req, r) => {
  const parsed = await readJson(req, z.object({ main: z.number().int(), hardCap: z.number().int(), pilot: z.number().int() }).strict(), 256);
  if (!parsed.ok) return parsed.res;
  await setTargets(r, parsed.data.main, parsed.data.hardCap, parsed.data.pilot);
  return json({ ok: true });
});
