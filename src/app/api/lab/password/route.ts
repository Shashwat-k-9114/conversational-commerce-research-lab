import { z } from "zod";
import { readJson } from "@/lib/server/security";
import { changePassword } from "@/lib/server/auth";
import { labRoute } from "@/lib/server/route";

export const POST = labRoute(async (req, r) => {
  const parsed = await readJson(req, z.object({ current: z.string().max(200), next: z.string().max(200) }).strict(), 1024);
  if (!parsed.ok) return parsed.res;
  return changePassword(r, parsed.data.current, parsed.data.next);
});
