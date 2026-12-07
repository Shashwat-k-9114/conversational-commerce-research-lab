import { createHash, createHmac, randomBytes, scrypt as scryptCb, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { NextResponse, type NextRequest } from "next/server";
import type { z } from "zod";
import { env } from "@/lib/env";

const scrypt = promisify(scryptCb) as (pw: string, salt: Buffer, len: number, opts: object) => Promise<Buffer>;

export const randomToken = (bytes = 32) => randomBytes(bytes).toString("base64url");
export const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");
/** Keyed hash for tokens stored in the DB (a DB leak alone cannot be replayed). */
export const tokenHash = (token: string) => createHmac("sha256", env().SESSION_PEPPER).update(token).digest("hex");

/** Human-friendly code without ambiguous characters, e.g. "K7QF-3MXP-9TRA". */
export function humanCode(groups = 3): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = randomBytes(groups * 4);
  let out = "";
  for (let i = 0; i < groups * 4; i++) {
    if (i && i % 4 === 0) out += "-";
    out += alphabet[bytes[i]! % alphabet.length];
  }
  return out;
}

const SCRYPT = { N: 2 ** 15, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };
export async function hashPassword(pw: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await scrypt(pw, salt, 64, SCRYPT);
  return `scrypt$${SCRYPT.N}$${SCRYPT.r}$${SCRYPT.p}$${salt.toString("base64")}$${key.toString("base64")}`;
}
export async function verifyPassword(pw: string, stored: string | null): Promise<boolean> {
  // Always do the work so timing does not reveal whether an account exists.
  const parts = (stored ?? "scrypt$32768$8$1$AAAAAAAAAAAAAAAAAAAAAA==$AAAA").split("$");
  const [, n, r, p, saltB64, keyB64] = parts;
  const expected = Buffer.from(keyB64 ?? "", "base64");
  const key = await scrypt(pw, Buffer.from(saltB64 ?? "", "base64"), Math.max(expected.length, 16), { N: Number(n), r: Number(r), p: Number(p), maxmem: SCRYPT.maxmem });
  return stored !== null && key.length === expected.length && timingSafeEqual(key, expected);
}

/** Password policy: ≥ 12 chars, not all one class, not a trivially common phrase. */
export function passwordProblems(pw: string, email: string): string[] {
  const p: string[] = [];
  if (pw.length < 12) p.push("Use at least 12 characters.");
  if (pw.length > 200) p.push("Use at most 200 characters.");
  const classes = [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/].filter((re) => re.test(pw)).length;
  if (classes < 3 && pw.length < 20) p.push("Mix at least three of: lowercase, uppercase, digits, symbols (or use 20+ characters).");
  const lower = pw.toLowerCase();
  if (["password", "qwerty", "123456", "letmein", "welcome", "research"].some((w) => lower.includes(w))) p.push("Avoid common words such as 'password'.");
  if (email && lower.includes(email.split("@")[0]!.toLowerCase())) p.push("Do not include your email name.");
  return p;
}

/* ------------------------------------------------------------------ HTTP helpers */

export function json(data: unknown, status = 200, headers: Record<string, string> = {}) {
  return NextResponse.json(data, { status, headers: { "Cache-Control": "no-store", ...headers } });
}
export const problem = (status: number, code: string, message: string) => json({ error: { code, message } }, status);

/** CSRF defence for state-changing requests: same-origin Origin header + JSON content type. */
export function sameOrigin(req: NextRequest): boolean {
  const origin = req.headers.get("origin");
  if (!origin) return false;
  const allowed = new Set<string>([req.nextUrl.origin]);
  const configured = process.env.APP_ORIGIN;
  if (configured) allowed.add(configured);
  return allowed.has(origin);
}

export async function readJson<T extends z.ZodTypeAny>(req: NextRequest, schema: T, maxBytes = 16_384): Promise<{ ok: true; data: z.infer<T> } | { ok: false; res: NextResponse }> {
  if (!sameOrigin(req)) return { ok: false, res: problem(403, "BAD_ORIGIN", "Request origin not allowed") };
  if (!(req.headers.get("content-type") ?? "").includes("application/json")) return { ok: false, res: problem(415, "BAD_CONTENT_TYPE", "JSON required") };
  const text = await req.text();
  if (text.length > maxBytes) return { ok: false, res: problem(413, "TOO_LARGE", "Request too large") };
  let raw: unknown;
  try { raw = JSON.parse(text); } catch { return { ok: false, res: problem(400, "BAD_JSON", "Malformed JSON") }; }
  const parsed = schema.safeParse(raw);
  if (!parsed.success) return { ok: false, res: problem(422, "INVALID", parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).slice(0, 3).join("; ")) };
  return { ok: true, data: parsed.data };
}

/** A coarse, non-identifying requester key for rate limiting (HMAC of IP; the raw IP is never stored). */
export function requesterKey(req: NextRequest): string {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || req.headers.get("x-real-ip") || "unknown";
  return createHmac("sha256", env().SESSION_PEPPER).update(`ip:${ip}`).digest("hex").slice(0, 32);
}

/** Neutralise spreadsheet formula injection in exported cells. */
export function csvCell(v: unknown): string {
  if (v === null || v === undefined) return "";
  let s = v instanceof Date ? v.toISOString() : typeof v === "object" ? JSON.stringify(v) : String(v);
  if (/^[=+\-@\t\r]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}
export function toCsv(rows: Record<string, unknown>[], columns?: string[]): string {
  const cols = columns ?? (rows[0] ? Object.keys(rows[0]) : []);
  return [cols.join(","), ...rows.map((r) => cols.map((c) => csvCell(r[c])).join(","))].join("\n") + "\n";
}
