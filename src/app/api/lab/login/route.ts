import type { NextRequest } from "next/server";
import { z } from "zod";
import { readJson } from "@/lib/server/security";
import { login } from "@/lib/server/auth";
import { mapError } from "@/lib/server/route";

export async function POST(req: NextRequest) {
  try {
    const parsed = await readJson(req, z.object({ email: z.string().email().max(200), password: z.string().min(1).max(200) }).strict(), 1024);
    if (!parsed.ok) return parsed.res;
    return await login(req, parsed.data.email, parsed.data.password);
  } catch (e) { return mapError(e, null); }
}
