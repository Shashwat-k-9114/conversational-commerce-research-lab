import type { NextRequest } from "next/server";
import { z } from "zod";
import { json, problem, readJson, requesterKey } from "@/lib/server/security";
import { withdrawByCode } from "@/lib/server/participant";
import { rateLimit } from "@/lib/server/ops";
import { mapError } from "@/lib/server/route";

export async function POST(req: NextRequest) {
  try {
    const parsed = await readJson(req, z.object({ code: z.string().min(10).max(20) }).strict(), 256);
    if (!parsed.ok) return parsed.res;
    if (!(await rateLimit(`withdraw:${requesterKey(req)}`, 10, 3600))) return problem(429, "RATE_LIMITED", "Too many attempts. Try again later or email the researchers.");
    const ok = await withdrawByCode(parsed.data.code);
    // Same response either way so codes cannot be probed for existence.
    return json({ ok: true, processed: ok ? "done" : "done" });
  } catch (e) { return mapError(e, null); }
}
