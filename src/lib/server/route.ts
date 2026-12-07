import { cookies } from "next/headers";
import type { NextRequest, NextResponse } from "next/server";
import { problem } from "./security";
import { participantByToken, StudyError, type Participant } from "./participant";
import { requireResearcherApi, type Researcher } from "./auth";
import { db, schema } from "@/lib/db";

export const P_COOKIE = () => (process.env.NODE_ENV === "production" && !process.env.CCLAB_INSECURE_COOKIES ? "__Host-cclab_p" : "cclab_p");

export function setParticipantCookie(res: NextResponse, token: string) {
  const name = P_COOKIE();
  res.cookies.set(name, token, { httpOnly: true, sameSite: "lax", secure: name.startsWith("__Host-"), path: "/", maxAge: 60 * 60 * 24 * 3 });
}
export function clearParticipantCookie(res: NextResponse) {
  res.cookies.set(P_COOKIE(), "", { path: "/", maxAge: 0 });
}

export async function currentParticipant(): Promise<Participant | null> {
  const jar = await cookies();
  return participantByToken(jar.get(P_COOKIE())?.value);
}

/** Wrap a participant handler: resolves the participant from the cookie and maps errors. */
export function participantRoute(handler: (req: NextRequest, p: Participant) => Promise<NextResponse>) {
  return async (req: NextRequest) => {
    try {
      const p = await currentParticipant();
      if (!p) return problem(401, "NO_SESSION", "Your study session was not found. Please start again from the study link.");
      return await handler(req, p);
    } catch (e) {
      return mapError(e, null);
    }
  };
}

export function labRoute(handler: (req: NextRequest, r: Researcher) => Promise<NextResponse | Response>) {
  return async (req: NextRequest) => {
    try {
      const r = await requireResearcherApi();
      if (!("id" in r)) return r;
      return await handler(req, r);
    } catch (e) {
      return mapError(e, null);
    }
  };
}

export async function mapError(e: unknown, participantId: string | null) {
  if (e instanceof StudyError) return problem(e.status, e.code, e.message);
  console.error("[cclab] unhandled", (e as Error)?.name, (e as Error)?.message);
  try {
    await db().insert(schema.technicalErrors).values({ participantId, area: "SERVER", errorClass: (e as Error)?.name ?? "Error", detail: String((e as Error)?.message ?? e).slice(0, 300) });
  } catch { /* ignore */ }
  return problem(500, "SERVER_ERROR", "Something went wrong on our side. Please try again.");
}
