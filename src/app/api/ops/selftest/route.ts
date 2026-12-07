import { timingSafeEqual } from "node:crypto";
import type { NextRequest } from "next/server";
import { sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { json, problem, randomToken, sha256 } from "@/lib/server/security";
import { consumeLlmRequest, getExperiment, rateLimit, recordLlmUsage } from "@/lib/server/ops";
import { respondLlm, LLM_CONFIG, LlmError } from "@/lib/assistants/llm";
import { respondTraditional } from "@/lib/assistants/traditional";
import { signPreview, syncConfigVersion } from "@/lib/server/lab";

export const maxDuration = 60;
export const dynamic = "force-dynamic";

/**
 * Operator self-test, protected by the OPS_TOKEN secret (Authorization: Bearer ...). Used for deployment
 * verification and bounded live-LLM checks without a researcher session. Remove OPS_TOKEN to disable.
 * It never returns participant data.
 */
function authorised(req: NextRequest) {
  const expected = process.env.OPS_TOKEN;
  const got = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (!expected || expected.length < 32 || !got) return false;
  const a = Buffer.from(sha256(expected)), b = Buffer.from(sha256(got));
  return timingSafeEqual(a, b);
}

export async function POST(req: NextRequest) {
  if (!authorised(req)) return problem(404, "NOT_FOUND", "Not found");
  if (!(await rateLimit("ops:selftest", 60, 86400))) return problem(429, "RATE_LIMITED", "Daily self-test budget used");
  const action = req.nextUrl.searchParams.get("action") ?? "db";
  if (action === "db") {
    const [r] = await db().execute<{ tables: number; migrations: number }>(sql`select
      (select count(*) from information_schema.tables where table_schema = 'public')::int as tables,
      (select count(*) from drizzle.__drizzle_migrations)::int as migrations`).catch(async () => db().execute<{ tables: number; migrations: number }>(sql`select (select count(*) from information_schema.tables where table_schema='public')::int as tables, -1 as migrations`));
    const exp = await getExperiment();
    const cfg = await syncConfigVersion();
    return json({ ok: true, tables: r?.tables, migrations: r?.migrations, lifecycle: exp.lifecycleState, ethics: exp.ethicsStatus, config: cfg });
  }
  if (action === "llm") {
    if (!(await rateLimit("ops:llm", 25, 86400))) return problem(429, "RATE_LIMITED", "Daily live-LLM test budget used");
    if (!(await consumeLlmRequest())) return problem(503, "QUOTA", "Daily LLM capacity used");
    const message = (req.nextUrl.searchParams.get("q") ?? "I need headphones for my commute and calls under 5000. What do you suggest?").slice(0, 400);
    const task = req.nextUrl.searchParams.get("task") === "T2_SPEAKERS" ? "T2_SPEAKERS" : "T1_HEADPHONES";
    const t0 = Date.now();
    try {
      const reply = await respondLlm({ taskId: task, history: [], message }, "LIVE");
      await recordLlmUsage(reply.meta?.inputTokens ?? 0, reply.meta?.outputTokens ?? 0, false);
      return json({ ok: true, latencyMs: Date.now() - t0, model: LLM_CONFIG.model, reply, traditional: respondTraditional({ taskId: task, history: [], message }) });
    } catch (e) {
      await recordLlmUsage(0, 0, true);
      return json({ ok: false, latencyMs: Date.now() - t0, errorClass: e instanceof LlmError ? e.errorClass : "EXCEPTION", message: (e as Error).message }, 502);
    }
  }
  if (action === "preview") {
    const expires = Date.now() + 24 * 3600 * 1000;
    return json({ ok: true, path: `/study?preview=${encodeURIComponent(signPreview(expires, randomToken(9)))}`, expiresAt: new Date(expires).toISOString() });
  }
  return problem(400, "BAD_ACTION", "Unknown action");
}
