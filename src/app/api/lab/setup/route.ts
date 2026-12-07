import type { NextRequest } from "next/server";
import { z } from "zod";
import { readJson } from "@/lib/server/security";
import { redeemInvite } from "@/lib/server/auth";
import { mapError } from "@/lib/server/route";

export async function POST(req: NextRequest) {
  try {
    const parsed = await readJson(req, z.object({ token: z.string().min(20).max(100), password: z.string().min(1).max(200) }).strict(), 1024);
    if (!parsed.ok) return parsed.res;
    return await redeemInvite(req, parsed.data.token, parsed.data.password);
  } catch (e) { return mapError(e, null); }
}
