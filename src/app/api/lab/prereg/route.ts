import { z } from "zod";
import { json, readJson } from "@/lib/server/security";
import { labRoute } from "@/lib/server/route";
import { setPreregistration } from "@/lib/server/lab";

export const POST = labRoute(async (req, r) => {
  const parsed = await readJson(req, z.object({ url: z.string().url().max(300) }).strict(), 512);
  if (!parsed.ok) return parsed.res;
  await setPreregistration(r, parsed.data.url);
  return json({ ok: true });
});
