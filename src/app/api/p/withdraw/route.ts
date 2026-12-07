import { NextResponse } from "next/server";
import { z } from "zod";
import { readJson } from "@/lib/server/security";
import { clearParticipantCookie, participantRoute } from "@/lib/server/route";
import { withdraw } from "@/lib/server/participant";

export const POST = participantRoute(async (req, p) => {
  const parsed = await readJson(req, z.object({ confirm: z.literal(true) }).strict(), 128);
  if (!parsed.ok) return parsed.res;
  await withdraw(p.id, "IN_STUDY");
  const res = NextResponse.json({ ok: true });
  clearParticipantCookie(res);
  return res;
});
