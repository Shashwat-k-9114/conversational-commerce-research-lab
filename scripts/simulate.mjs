#!/usr/bin/env node
/**
 * Synthetic participant simulator. Drives full journeys through the real HTTP API of an ISOLATED
 * deployment (LLM_MODE=FIXTURE, CCLAB_ALLOW_SYNTHETIC=1, separate database). Never point this at production.
 *   node scripts/simulate.mjs --base http://localhost:3100 --n 120 --out sim-manifest.json
 */
import { writeFileSync } from "node:fs";
import { randomUUID } from "node:crypto";

const args = Object.fromEntries(process.argv.slice(2).reduce((a, v, i, arr) => (v.startsWith("--") ? [...a, [v.slice(2), arr[i + 1]]] : a), []));
const BASE = args.base ?? "http://localhost:3100";
const N = Number(args.n ?? 120);
const OUT = args.out ?? "sim-manifest.json";
if (/vercel\.app|https:/.test(BASE) && !args.force) { console.error("Refusing to simulate against a non-local deployment"); process.exit(2); }

let seed = 20261208;
const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
const pick = (xs) => xs[Math.floor(rnd() * xs.length)];

class Client {
  constructor() { this.cookie = ""; this.calls = 0; }
  async req(path, body, method) {
    this.calls++;
    const res = await fetch(BASE + path, {
      method: method ?? (body === undefined ? "GET" : "POST"),
      headers: { Origin: BASE, "Content-Type": "application/json", Cookie: this.cookie, "User-Agent": pick(["Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Safari", "Mozilla/5.0 (Linux; Android 15; Pixel) Chrome/140 Mobile Safari", "Mozilla/5.0 (Windows NT 10.0) Chrome/140 Safari"]) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const set = res.headers.get("set-cookie");
    if (set) this.cookie = set.split(";")[0];
    const data = await res.json().catch(() => ({}));
    return { status: res.status, data };
  }
}

const SCENARIOS = [
  ["complete", 64], ["complete_none_both", 8], ["complete_duplicates", 8], ["complete_with_events", 10], ["dropout_task1", 6], ["dropout_q2", 4],
  ["decline", 4], ["ineligible", 4], ["withdraw_midway", 4], ["withdraw_by_code", 3], ["resume_later", 4], ["invalid_inputs", 3],
];
const bag = SCENARIOS.flatMap(([s, w]) => Array(w).fill(s));

async function journey(i) {
  const scenario = i < bag.length ? bag[i] : pick(bag);
  const c = new Client();
  const rec = { i, scenario, expect: {}, errors: [] };
  const ok = (r, what) => { if (r.status >= 400) rec.errors.push(`${what}: ${r.status} ${r.data?.error?.code}`); return r; };
  const elig = { isAdult: true, understandsEnglish: true, shoppedOnlineLast12m: true, previouslyParticipated: scenario === "ineligible" };
  ok(await c.req("/api/p/start", { eligibility: elig, client: { viewportWidth: pick([360, 390, 430, 1440]), utcOffsetMinutes: -330, language: "en-IN" }, source: pick(["reddit", "surveycircle", "linkedin", "direct", "bogus<script>"]), synthetic: true }), "start");
  if (scenario === "ineligible") { rec.expect.status = "INELIGIBLE"; return rec; }
  if (scenario === "invalid_inputs") {
    const bad = [
      await c.req("/api/p/consent", { decision: "MAYBE", acknowledgements: {}, transcriptRetention: false }),
      await c.req("/api/p/consent", { decision: "AGREED", acknowledgements: { readInformation: true }, transcriptRetention: false }),
      await c.req("/api/p/questionnaire", { answers: { tias01: 99 } }),
      await c.req("/api/p/select", { productId: "X99", selectionChanges: 0 }),
      await c.req("/api/p/events", { events: [{ type: "keystroke", idempotencyKey: randomUUID(), clientTimestamp: Date.now(), seq: 1, payload: {} }] }),
    ];
    rec.invalidStatuses = bad.map((b) => b.status);
    rec.expect.status = "ACTIVE";
    return rec;
  }
  const decision = scenario === "decline" ? "DECLINED" : "AGREED";
  const acks = { readInformation: true, voluntary: true, noPersonalInfoInChat: true, aiProcessing: true, dataUse: true, adult: true };
  const consent = ok(await c.req("/api/p/consent", { decision, acknowledgements: decision === "AGREED" ? acks : {}, transcriptRetention: rnd() < 0.3 }), "consent");
  if (decision === "DECLINED") { rec.expect.status = "DECLINED"; return rec; }
  ok(await c.req("/api/p/baseline", { ageBracket: pick(["18-24", "25-34", "35-44", "45-54"]), country: pick(["India", "India", "United Kingdom", "Other"]), onlineShoppingFreq: "weekly", chatbotUseFreq: pick(["never", "monthly"]), genAiUseFreq: pick(["daily", "weekly", "never"]), aiFamiliarity: 1 + Math.floor(rnd() * 7), techConfidence: 1 + Math.floor(rnd() * 7) }), "baseline");
  if (scenario === "withdraw_midway") { ok(await c.req("/api/p/withdraw", { confirm: true }), "withdraw"); rec.expect.status = "WITHDRAWN"; return rec; }

  for (const period of [1, 2]) {
    const st = ok(await c.req("/api/p/state"), "state");
    const products = st.data.products ?? [];
    const history = [];
    const turns = 1 + Math.floor(rnd() * 4);
    for (let t = 0; t < turns; t++) {
      const msg = pick(["What do you recommend for my needs?", "Which is cheapest with good battery?", "compare the top two", "is it waterproof?", "My name is Test Person, phone 9876543210"]);
      const key = randomUUID();
      const r = ok(await c.req("/api/p/chat", { message: msg, idempotencyKey: key, clientHistory: history }), "chat");
      if (scenario === "complete_duplicates" && t === 0) ok(await c.req("/api/p/chat", { message: msg, idempotencyKey: key, clientHistory: history }), "chat-dup");
      history.push({ role: "participant", text: msg }, { role: "assistant", text: r.data.reply?.text ?? "", productIds: r.data.reply?.productIds ?? [] });
    }
    if (scenario === "complete_with_events") {
      const evs = products.slice(0, 4).flatMap((p, k) => [
        { type: "product_detail_open", idempotencyKey: randomUUID(), clientTimestamp: Date.now(), seq: k * 2 + 1, payload: { productId: p.id, from: "list" } },
        { type: "product_detail_close", idempotencyKey: randomUUID(), clientTimestamp: Date.now(), seq: k * 2 + 2, payload: { productId: p.id, dwellMs: 1500 + k * 100 } },
      ]);
      const r1 = ok(await c.req("/api/p/events", { events: evs }), "events");
      const r2 = ok(await c.req("/api/p/events", { events: evs }), "events-dup");
      rec.events = { accepted: r1.data.accepted, duplicates: r2.data.duplicates };
    }
    if (scenario === "dropout_task1" && period === 1) { rec.expect.status = "ACTIVE"; rec.expect.stage = "TASK_1"; return rec; }
    const lastRec = history.filter((h) => h.role === "assistant").flatMap((h) => h.productIds ?? []);
    const none = scenario === "complete_none_both" || rnd() < 0.08;
    const productId = none ? null : (rnd() < 0.6 && lastRec.length ? lastRec[0] : pick(products).id);
    const selBody = { productId, selectionChanges: Math.floor(rnd() * 3) };
    if (scenario === "complete_duplicates") await Promise.all([c.req("/api/p/select", selBody), c.req("/api/p/select", selBody)]);
    else ok(await c.req("/api/p/select", selBody), "select");
    const q = ok(await c.req("/api/p/state"), "state-q").data.questionnaire;
    if (scenario === "dropout_q2" && period === 2) { rec.expect.status = "ACTIVE"; rec.expect.stage = "QUESTIONNAIRE_2"; return rec; }
    const base = 2 + Math.floor(rnd() * 5);
    const answers = Object.fromEntries(q.items.map((it) => [it.id, it.id === "attn01" ? (rnd() < 0.9 ? 2 : 5) : Math.min(7, Math.max(1, base + Math.round(rnd() * 2 - 1)))]));
    if (scenario === "complete_duplicates") await Promise.all([c.req("/api/p/questionnaire", { answers }), c.req("/api/p/questionnaire", { answers })]);
    else ok(await c.req("/api/p/questionnaire", { answers }), "questionnaire");
    if (scenario === "resume_later" && period === 1) { await new Promise((r) => setTimeout(r, 300)); }
  }
  const fin = ok(await c.req("/api/p/state"), "state-final");
  if (!fin.data.questionnaire?.items?.length) rec.errors.push("final state has no questionnaire");
  ok(await c.req("/api/p/questionnaire", { answers: { pref01: pick([0, 1, 2]), useful01: pick([0, 1, 2]), mc01: pick([0, 1, 2, 3, 4]), fb01: rnd() < 0.3 ? "Email me at sim@example.com" : null } }), "final");
  const end = ok(await c.req("/api/p/state"), "state-end");
  rec.completed = end.data.stage === "COMPLETE";
  if (scenario === "withdraw_by_code") {
    const r = ok(await c.req("/api/withdraw", { code: consent.data.withdrawalCode }), "withdraw-code");
    rec.expect.status = "WITHDRAWN"; rec.withdrawnByCode = r.status === 200;
    return rec;
  }
  rec.expect.status = "COMPLETED";
  rec.calls = c.calls;
  return rec;
}

const started = Date.now();
const results = [];
let next = 0;
await Promise.all(Array.from({ length: 6 }, async () => { while (next < N) { const i = next++; try { results.push(await journey(i)); } catch (e) { results.push({ i, crash: String(e) }); } } }));
results.sort((a, b) => a.i - b.i);
const summary = {
  base: BASE, n: N, seconds: Math.round((Date.now() - started) / 1000),
  byScenario: Object.fromEntries(SCENARIOS.map(([s]) => [s, results.filter((r) => r.scenario === s).length])),
  expectedCompleted: results.filter((r) => r.expect?.status === "COMPLETED").length,
  expectedWithdrawn: results.filter((r) => r.expect?.status === "WITHDRAWN").length,
  unexpectedErrors: results.flatMap((r) => (r.errors ?? []).map((e) => `${r.i}/${r.scenario}: ${e}`)),
  crashes: results.filter((r) => r.crash).length,
};
writeFileSync(OUT, JSON.stringify({ summary, results }, null, 2));
console.log(JSON.stringify(summary, null, 2));
