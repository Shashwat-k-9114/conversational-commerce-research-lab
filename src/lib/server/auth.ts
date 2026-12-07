/** Researcher authentication: invite-only accounts, scrypt passwords, opaque DB-backed sessions. */
import { and, eq, gt, isNull, sql } from "drizzle-orm";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { NextResponse, type NextRequest } from "next/server";
import { db, schema } from "@/lib/db";
import { audit, rateLimit } from "./ops";
import { hashPassword, passwordProblems, problem, randomToken, requesterKey, tokenHash, verifyPassword } from "./security";

export const LAB_COOKIE = "__Host-cclab_lab";
const DEV_LAB_COOKIE = "cclab_lab";
const SESSION_HOURS = 12;
const IDLE_MINUTES = 60;
const LOCK_AFTER = 8;
const LOCK_MINUTES = 15;

export const labCookieName = () => (process.env.NODE_ENV === "production" && !process.env.CCLAB_INSECURE_COOKIES ? LAB_COOKIE : DEV_LAB_COOKIE);

export interface Researcher { id: string; email: string; displayName: string }

export async function currentResearcher(): Promise<Researcher | null> {
  const jar = await cookies();
  const token = jar.get(labCookieName())?.value;
  if (!token) return null;
  const h = tokenHash(token);
  const rows = await db()
    .select({ id: schema.researchers.id, email: schema.researchers.email, displayName: schema.researchers.displayName, lastSeenAt: schema.researcherSessions.lastSeenAt })
    .from(schema.researcherSessions)
    .innerJoin(schema.researchers, eq(schema.researchers.id, schema.researcherSessions.researcherId))
    .where(and(eq(schema.researcherSessions.tokenHash, h), isNull(schema.researcherSessions.revokedAt), gt(schema.researcherSessions.expiresAt, new Date()), eq(schema.researchers.disabled, false)));
  const r = rows[0];
  if (!r) return null;
  if (Date.now() - r.lastSeenAt.getTime() > IDLE_MINUTES * 60_000) {
    await db().update(schema.researcherSessions).set({ revokedAt: new Date() }).where(eq(schema.researcherSessions.tokenHash, h));
    return null;
  }
  if (Date.now() - r.lastSeenAt.getTime() > 60_000) {
    await db().update(schema.researcherSessions).set({ lastSeenAt: new Date() }).where(eq(schema.researcherSessions.tokenHash, h));
  }
  return { id: r.id, email: r.email, displayName: r.displayName };
}

/** For server components/pages: redirect to login if unauthenticated. */
export async function requireResearcherPage(): Promise<Researcher> {
  const r = await currentResearcher();
  if (!r) redirect("/lab/login");
  return r;
}

/** For route handlers: 401 response or the researcher. */
export async function requireResearcherApi(): Promise<Researcher | NextResponse> {
  const r = await currentResearcher();
  return r ?? problem(401, "UNAUTHENTICATED", "Sign in required");
}

function setSessionCookie(res: NextResponse, token: string) {
  const name = labCookieName();
  res.cookies.set(name, token, {
    httpOnly: true, sameSite: "strict", path: "/",
    secure: name === LAB_COOKIE, maxAge: SESSION_HOURS * 3600,
  });
}

async function startSession(researcherId: string, res: NextResponse) {
  const token = randomToken();
  await db().insert(schema.researcherSessions).values({ tokenHash: tokenHash(token), researcherId, expiresAt: new Date(Date.now() + SESSION_HOURS * 3600_000) });
  setSessionCookie(res, token);
}

export async function login(req: NextRequest, email: string, password: string): Promise<NextResponse> {
  const key = requesterKey(req);
  const normEmail = email.trim().toLowerCase();
  if (!(await rateLimit(`login:ip:${key}`, 10, 900)) || !(await rateLimit(`login:acct:${normEmail}`, 10, 900))) {
    return problem(429, "RATE_LIMITED", "Too many attempts. Try again in 15 minutes.");
  }
  const [r] = await db().select().from(schema.researchers).where(eq(schema.researchers.email, normEmail));
  const locked = r?.lockedUntil && r.lockedUntil > new Date();
  const ok = await verifyPassword(password, r?.passwordHash ?? null);
  if (!r || !ok || locked || r.disabled) {
    if (r && !locked) {
      const failed = r.failedLogins + 1;
      await db().update(schema.researchers).set({
        failedLogins: failed,
        lockedUntil: failed >= LOCK_AFTER ? new Date(Date.now() + LOCK_MINUTES * 60_000) : null,
      }).where(eq(schema.researchers.id, r.id));
    }
    await audit(r?.id ?? null, "LOGIN_FAILED", null, { locked: Boolean(locked) });
    return problem(401, "INVALID_CREDENTIALS", "Email or password is incorrect, or the account is temporarily locked.");
  }
  await db().update(schema.researchers).set({ failedLogins: 0, lockedUntil: null }).where(eq(schema.researchers.id, r.id));
  const res = NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
  await startSession(r.id, res);
  await audit(r.id, "LOGIN", null);
  return res;
}

export async function logout(): Promise<NextResponse> {
  const jar = await cookies();
  const token = jar.get(labCookieName())?.value;
  if (token) {
    const h = tokenHash(token);
    const [s] = await db().update(schema.researcherSessions).set({ revokedAt: new Date() }).where(eq(schema.researcherSessions.tokenHash, h)).returning();
    if (s) await audit(s.researcherId, "LOGOUT", null);
  }
  const res = NextResponse.json({ ok: true });
  res.cookies.set(labCookieName(), "", { maxAge: 0, path: "/" });
  return res;
}

export async function revokeAllSessions(researcherId: string, exceptCurrent = false) {
  const jar = await cookies();
  const current = jar.get(labCookieName())?.value;
  const keep = exceptCurrent && current ? tokenHash(current) : "";
  await db().update(schema.researcherSessions).set({ revokedAt: new Date() })
    .where(and(eq(schema.researcherSessions.researcherId, researcherId), isNull(schema.researcherSessions.revokedAt), sql`token_hash <> ${keep}`));
}

/** One-time invite: lets a researcher set their own password. Tokens are stored only as keyed hashes. */
export async function redeemInvite(req: NextRequest, token: string, password: string): Promise<NextResponse> {
  if (!(await rateLimit(`invite:${requesterKey(req)}`, 10, 900))) return problem(429, "RATE_LIMITED", "Too many attempts.");
  const h = tokenHash(token);
  const [inv] = await db().select().from(schema.researcherInvites).where(eq(schema.researcherInvites.tokenHash, h));
  if (!inv || inv.usedAt || inv.expiresAt < new Date()) return problem(400, "INVITE_INVALID", "This setup link is invalid, expired or already used.");
  const [r] = await db().select().from(schema.researchers).where(eq(schema.researchers.id, inv.researcherId));
  if (!r) return problem(400, "INVITE_INVALID", "This setup link is invalid.");
  const issues = passwordProblems(password, r.email);
  if (issues.length) return problem(422, "WEAK_PASSWORD", issues.join(" "));
  const hash = await hashPassword(password);
  const used = await db().transaction(async (tx) => {
    const marked = await tx.update(schema.researcherInvites).set({ usedAt: new Date() })
      .where(and(eq(schema.researcherInvites.tokenHash, h), isNull(schema.researcherInvites.usedAt))).returning();
    if (!marked.length) return false;
    await tx.update(schema.researchers).set({ passwordHash: hash, passwordUpdatedAt: new Date(), failedLogins: 0, lockedUntil: null }).where(eq(schema.researchers.id, r.id));
    await tx.update(schema.researcherSessions).set({ revokedAt: new Date() }).where(and(eq(schema.researcherSessions.researcherId, r.id), isNull(schema.researcherSessions.revokedAt)));
    return true;
  });
  if (!used) return problem(400, "INVITE_INVALID", "This setup link was already used.");
  await audit(r.id, "PASSWORD_SET_VIA_INVITE", null);
  const res = NextResponse.json({ ok: true });
  await startSession(r.id, res);
  return res;
}

export async function changePassword(researcher: Researcher, current: string, next: string): Promise<NextResponse> {
  const [r] = await db().select().from(schema.researchers).where(eq(schema.researchers.id, researcher.id));
  if (!r || !(await verifyPassword(current, r.passwordHash))) return problem(401, "INVALID_CREDENTIALS", "Current password is incorrect.");
  const issues = passwordProblems(next, r.email);
  if (issues.length) return problem(422, "WEAK_PASSWORD", issues.join(" "));
  await db().update(schema.researchers).set({ passwordHash: await hashPassword(next), passwordUpdatedAt: new Date() }).where(eq(schema.researchers.id, r.id));
  await revokeAllSessions(r.id, true);
  await audit(r.id, "PASSWORD_CHANGED", null);
  return NextResponse.json({ ok: true });
}
