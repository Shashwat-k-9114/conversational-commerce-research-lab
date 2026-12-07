"use client";
/** Participant-side API client and batched, retry-safe event queue. */

export class ApiError extends Error {
  constructor(public status: number, public code: string, message: string) { super(message); }
}

export async function api<T>(path: string, body?: unknown, opts: { method?: string; retries?: number } = {}): Promise<T> {
  const method = opts.method ?? (body === undefined ? "GET" : "POST");
  let attempt = 0;
  // Retries only on network failure / 502-504, never on 4xx (those are final answers).
  for (;;) {
    try {
      const res = await fetch(path, {
        method, credentials: "same-origin", cache: "no-store",
        headers: body === undefined ? undefined : { "Content-Type": "application/json" },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (res.status >= 502 && res.status <= 504 && attempt < (opts.retries ?? 0)) throw new ApiError(res.status, "RETRY", "");
        const err = (data as { error?: { code?: string; message?: string } }).error;
        throw new ApiError(res.status, err?.code ?? "ERROR", err?.message ?? "Something went wrong. Please try again.");
      }
      return data as T;
    } catch (e) {
      const retryable = !(e instanceof ApiError) || e.code === "RETRY";
      if (retryable && attempt < (opts.retries ?? 0)) {
        attempt++;
        await new Promise((r) => setTimeout(r, 600 * attempt));
        continue;
      }
      if (e instanceof ApiError) throw e;
      throw new ApiError(0, "NETWORK", "We could not reach the study server. Check your connection and try again.");
    }
  }
}

type QueuedEvent = { type: string; idempotencyKey: string; clientTimestamp: number; seq: number; payload: Record<string, unknown> };

const QUEUE_KEY = "cclab_event_queue";
let queue: QueuedEvent[] = [];
let seq = 0;
let timer: ReturnType<typeof setTimeout> | null = null;
let flushing = false;

function load() {
  try { queue = JSON.parse(sessionStorage.getItem(QUEUE_KEY) ?? "[]"); seq = Number(sessionStorage.getItem(QUEUE_KEY + "_seq") ?? "0"); } catch { queue = []; }
}
function save() {
  try { sessionStorage.setItem(QUEUE_KEY, JSON.stringify(queue.slice(-200))); sessionStorage.setItem(QUEUE_KEY + "_seq", String(seq)); } catch { /* ignore */ }
}
if (typeof window !== "undefined") {
  load();
  window.addEventListener("online", () => void flush());
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") void flush(true); });
}

export function track(type: string, payload: Record<string, unknown> = {}) {
  queue.push({ type, idempotencyKey: crypto.randomUUID(), clientTimestamp: Date.now(), seq: ++seq, payload });
  save();
  if (queue.length >= 20) void flush();
  else if (!timer) timer = setTimeout(() => { timer = null; void flush(); }, 4000);
}

/** Sends up to 50 events. Server dedupes by idempotency key, so retries are safe. */
export async function flush(keepalive = false) {
  if (flushing || !queue.length) return;
  flushing = true;
  const batch = queue.slice(0, 50);
  try {
    const res = await fetch("/api/p/events", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ events: batch }), keepalive, credentials: "same-origin" });
    if (res.ok || (res.status >= 400 && res.status < 500 && res.status !== 429)) {
      const sent = new Set(batch.map((b) => b.idempotencyKey));
      queue = queue.filter((q) => !sent.has(q.idempotencyKey));
      save();
    }
  } catch { /* stay queued; retried on next flush/online */ }
  finally {
    flushing = false;
    if (queue.length && !keepalive) timer = setTimeout(() => { timer = null; void flush(); }, 5000);
  }
}

export const inr = (n: number) => `₹${n.toLocaleString("en-IN")}`;
export function uuid() { return crypto.randomUUID(); }

export function store<T>(key: string, value?: T): T | null {
  try {
    if (value !== undefined) { sessionStorage.setItem(key, JSON.stringify(value)); return value; }
    const raw = sessionStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch { return null; }
}
