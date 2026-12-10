/** Operational primitives: rate limiting, LLM quota/concurrency, audit logging, experiment state. */
import { sql, eq } from "drizzle-orm";
import { db, schema, type DB } from "@/lib/db";
import { env } from "@/lib/env";
import type { LifecycleState } from "@/lib/lifecycle";

type Tx = Parameters<Parameters<DB["transaction"]>[0]>[0];
type Exec = DB | Tx;

/** Fixed-window counter. Returns true when the request is within the limit. */
export async function rateLimit(bucket: string, limit: number, windowSeconds: number, d: Exec = db()): Promise<boolean> {
  const rows = await d.execute<{ count: number }>(sql`
    insert into rate_limits (bucket, window_start, count)
    values (${bucket}, to_timestamp(floor(extract(epoch from now()) / ${windowSeconds}) * ${windowSeconds}), 1)
    on conflict (bucket, window_start) do update set count = rate_limits.count + 1
    returning count`);
  return Number(rows[0]?.count ?? 0) <= limit;
}

export async function audit(researcherId: string | null, action: string, target: string | null, detail?: unknown, d: Exec = db()) {
  await d.insert(schema.auditLog).values({ researcherId, action, target, detail: (detail ?? null) as object });
}

export async function getExperiment(d: Exec = db()) {
  const [e] = await d.select().from(schema.experiments).where(eq(schema.experiments.id, env().EXPERIMENT_ID));
  if (!e) throw new Error("Experiment not initialised (run the seed migration)");
  return { ...e, lifecycleState: e.lifecycleState as LifecycleState };
}

/* ------------------------------------------------------------------ LLM quota */

/** Per-participant reservation: enough for the G-condition message cap plus retries. */
export const LLM_RESERVATION_PER_PARTICIPANT = 7; // 6 participant messages + 1 retry margin

const today = sql`(now() at time zone 'utc')::date`;

async function ensureDay(d: Exec) {
  await d.execute(sql`insert into llm_quota_days (day, request_limit) values (${today}, ${env().LLM_DAILY_REQUEST_LIMIT}) on conflict (day) do nothing`);
}

/** Reserve quota for a new participant. Returns false (enrolment should wait) if the day cannot fit them. */
export async function reserveParticipantQuota(d: Exec = db()): Promise<boolean> {
  await ensureDay(d);
  const rows = await d.execute<{ day: string }>(sql`
    update llm_quota_days set requests_reserved = requests_reserved + ${LLM_RESERVATION_PER_PARTICIPANT}
    where day = ${today} and requests_used + requests_reserved + ${LLM_RESERVATION_PER_PARTICIPANT} <= request_limit
    returning day`);
  return rows.length === 1;
}

/** Consume one request. Uses the reservation first; falls back to free headroom (for resumed sessions). */
export async function consumeLlmRequest(d: Exec = db()): Promise<boolean> {
  await ensureDay(d);
  const rows = await d.execute<{ day: string }>(sql`
    update llm_quota_days set
      requests_used = requests_used + 1,
      requests_reserved = greatest(requests_reserved - 1, 0)
    where day = ${today} and (requests_reserved > 0 or requests_used + requests_reserved < request_limit)
    returning day`);
  return rows.length === 1;
}

export async function recordLlmUsage(inputTokens: number, outputTokens: number, failed: boolean, d: Exec = db()) {
  await d.execute(sql`update llm_quota_days set input_tokens = input_tokens + ${inputTokens}, output_tokens = output_tokens + ${outputTokens},
    failures = failures + ${failed ? 1 : 0} where day = ${today}`);
}

/** Release an unused reservation when a participant finishes/withdraws (best effort). */
export async function releaseReservation(n: number, d: Exec = db()) {
  if (n <= 0) return;
  await d.execute(sql`update llm_quota_days set requests_reserved = greatest(requests_reserved - ${n}, 0) where day = ${today}`);
}

/** Concurrency slot with expiry so crashed requests cannot leak slots forever. */
export async function acquireInflight(d: Exec = db()): Promise<string | null> {
  return d.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(4242)`);
    await tx.execute(sql`delete from llm_inflight where expires_at < now()`);
    const [{ n }] = (await tx.execute<{ n: number }>(sql`select count(*)::int as n from llm_inflight`)) as unknown as [{ n: number }];
    if (Number(n) >= env().LLM_MAX_CONCURRENCY) return null;
    const [row] = await tx.insert(schema.llmInflight).values({ expiresAt: new Date(Date.now() + 30_000) }).returning({ id: schema.llmInflight.id });
    return row!.id;
  });
}
export async function releaseInflight(id: string, d: Exec = db()) {
  await d.delete(schema.llmInflight).where(eq(schema.llmInflight.id, id));
}

export async function quotaStatus(d: Exec = db()) {
  await ensureDay(d);
  const [row] = await d.execute<{ request_limit: number; requests_used: number; requests_reserved: number; input_tokens: number; output_tokens: number; failures: number }>(
    sql`select * from llm_quota_days where day = ${today}`);
  return row!;
}
