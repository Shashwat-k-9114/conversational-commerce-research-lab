import { z } from "zod";
import { json, readJson } from "@/lib/server/security";
import { labRoute } from "@/lib/server/route";
import { approveConfig } from "@/lib/server/lab";

export const POST = labRoute(async (req, r) => {
  const parsed = await readJson(req, z.object({ statement: z.literal("I have reviewed this configuration, the consent text and the instruments, and approve them for use.") }).strict(), 1024);
  if (!parsed.ok) return parsed.res;
  await approveConfig(r, parsed.data.statement);
  return json({ ok: true });
});
