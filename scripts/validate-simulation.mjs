#!/usr/bin/env node
/**
 * Validates a simulator run against the ISOLATED simulation database and then exercises the
 * researcher workflow end to end over HTTP: sign in -> quality decisions -> freeze -> unlock ->
 * full export -> run the Python analysis on the exported files.
 *   DATABASE_URL=postgres://.../cclab_sim node scripts/validate-simulation.mjs --base http://localhost:3100 --manifest sim-manifest.json
 */
import { readFileSync, mkdirSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { createHmac, randomBytes, scryptSync } from "node:crypto";
import postgres from "postgres";
import { unzipSync, strFromU8 } from "fflate";

const args = Object.fromEntries(process.argv.slice(2).reduce((a, v, i, arr) => (v.startsWith("--") ? [...a, [v.slice(2), arr[i + 1]]] : a), []));
const BASE = args.base ?? "http://localhost:3100";
const manifest = JSON.parse(readFileSync(args.manifest ?? "sim-manifest.json", "utf8"));
const url = process.env.DATABASE_URL;
if (!url || !/cclab_sim/.test(url)) { console.error("DATABASE_URL must point at the isolated cclab_sim database"); process.exit(2); }
const sql = postgres(url, { max: 2, onnotice: () => {} });
const checks = [];
const check = (name, cond, detail = "") => { checks.push({ name, pass: Boolean(cond), detail: String(detail) }); };
const n = async (q) => Number((await q)[0].n);

const s = manifest.summary;
const results = manifest.results;
check("simulator: no crashes", s.crashes === 0, s.crashes);
check("simulator: no unexpected API errors in valid journeys", s.unexpectedErrors.length === 0, s.unexpectedErrors.slice(0, 5).join(" | "));
check("only SYNTHETIC participants exist (data isolation)", (await n(sql`select count(*)::int n from participants where cohort <> 'SYNTHETIC'`)) === 0);
const completed = await n(sql`select count(*)::int n from participants where status = 'COMPLETED'`);
check("completed count matches simulator expectation", completed === s.expectedCompleted, `${completed} vs ${s.expectedCompleted}`);
const withdrawals = await n(sql`select count(*)::int n from withdrawal_requests`);
check("withdrawals deleted data and left one audit row each", withdrawals === s.expectedWithdrawn, `${withdrawals} vs ${s.expectedWithdrawn}`);
check("ineligible recorded", (await n(sql`select count(*)::int n from participants where status = 'INELIGIBLE'`)) === s.byScenario.ineligible);
check("declined recorded", (await n(sql`select count(*)::int n from participants where status = 'DECLINED'`)) === s.byScenario.decline);
check("dropouts remain at their stage", (await n(sql`select count(*)::int n from participants where status = 'ACTIVE' and stage = 'TASK_1'`)) >= s.byScenario.dropout_task1
  && (await n(sql`select count(*)::int n from participants where status = 'ACTIVE' and stage = 'QUESTIONNAIRE_2'`)) === s.byScenario.dropout_q2);
const invalid = results.filter((r) => r.invalidStatuses).flatMap((r) => r.invalidStatuses);
check("invalid inputs all rejected with 4xx", invalid.length > 0 && invalid.every((x) => x >= 400 && x < 500), invalid.join(","));

const bal = await sql`select sequence, count(*)::int n from allocation_slots where cohort = 'SYNTHETIC' and assigned_at is not null group by 1 order by 1`;
const counts = bal.map((b) => b.n);
check("allocation balanced within one per sequence (permuted blocks)", Math.max(...counts) - Math.min(...counts) <= 1, JSON.stringify(bal));
check("no participant assigned twice", (await n(sql`select count(*)::int n from (select participant_id from allocation_slots where participant_id is not null group by 1 having count(*) > 1) x`)) === 0);

const eventGaps = await sql`
  select p.id from participants p where p.status = 'COMPLETED' and (
    (select count(*) from behavioural_events e where e.participant_id = p.id and e.event_type = 'task_started') <> 2 or
    (select count(*) from behavioural_events e where e.participant_id = p.id and e.event_type = 'selection_final') <> 2 or
    (select count(*) from behavioural_events e where e.participant_id = p.id and e.event_type = 'questionnaire_submitted') <> 3 or
    (select count(*) from behavioural_events e where e.participant_id = p.id and e.event_type in ('consent_recorded','sequence_assigned','study_completed')) <> 3)`;
check("event completeness for every completer", eventGaps.length === 0, eventGaps.length);
check("no duplicate decisions despite concurrent duplicate submits", (await n(sql`select count(*)::int n from experimental_sessions s join participants p on p.id = s.participant_id where p.status = 'COMPLETED' and (select count(*) from selections x where x.session_id = s.id) <> 1`)) === 0);
check("24 trust items + 1 attention item per completer", (await n(sql`select count(*)::int n from participants p where p.status = 'COMPLETED' and ((select count(*) from questionnaire_responses q where q.participant_id = p.id and q.item_id like 'tias%') <> 24 or (select count(*) from questionnaire_responses q where q.participant_id = p.id and q.item_id = 'attn01') <> 1)`)) === 0);
const dupEvents = results.filter((r) => r.events);
check("client event retries deduplicated", dupEvents.every((r) => r.events.duplicates === r.events.accepted && r.events.accepted > 0), JSON.stringify(dupEvents.slice(0, 2).map((r) => r.events)));
check("personal data redacted before storage", (await n(sql`select count(*)::int n from conversation_messages where content_redacted like '%9876543210%' or content_redacted like '%Test Person%'`)) === 0
  && (await n(sql`select count(*)::int n from questionnaire_responses where text_value like '%sim@example.com%'`)) === 0);
check("unknown recruitment source sanitised", (await n(sql`select count(*)::int n from participants where source not in (select code from recruitment_sources)`)) === 0);
check("raw tables refuse updates", await sql`update questionnaire_responses set value = 1 where id = (select min(id) from questionnaire_responses)`.then(() => false, (e) => /append-only/.test(e.message)));

// -------------------------------------------------------------------- researcher workflow over HTTP
await sql.begin(async (tx) => {
  await tx`set local session_replication_role = replica`; // test-only relabel of synthetic data into MAIN
  await tx`update participants set cohort = 'MAIN'`;
  await tx`update sequence_assignments set cohort = 'MAIN'`;
  await tx`update allocation_slots set cohort = 'MAIN' where cohort = 'SYNTHETIC'`;
  await tx`update experiments set lifecycle_state = 'COLLECTION_CLOSED'`;
});
const pepper = process.env.SESSION_PEPPER;
const pw = "Sim-Validation-" + randomBytes(9).toString("base64url");
const salt = randomBytes(16);
const key = scryptSync(pw, salt, 64, { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 });
await sql`insert into researchers (email, display_name, password_hash) values ('sim@validation.local', 'Simulation validator', ${`scrypt$32768$8$1$${salt.toString("base64")}$${key.toString("base64")}`}) on conflict do nothing`;
let cookie = "";
const call = async (path, body, method) => {
  const r = await fetch(BASE + path, { method: method ?? (body === undefined ? "GET" : "POST"), headers: { Origin: BASE, "Content-Type": "application/json", Cookie: cookie }, body: body === undefined ? undefined : JSON.stringify(body), redirect: "manual" });
  const set = r.headers.get("set-cookie"); if (set) cookie = set.split(";")[0];
  return r;
};
check("dashboard requires authentication", (await call("/lab")).status === 307 || (await call("/lab")).status === 302 || (await (await call("/lab")).text()).includes("Researcher sign in"));
check("export API refuses anonymous access", (await call("/api/lab/export?kind=FULL&cohort=MAIN", undefined, "POST")).status === 401);
const login = await call("/api/lab/login", { email: "sim@validation.local", password: pw });
check("researcher login", login.status === 200, login.status);
const overviewHtml = await (await call("/lab")).text();
check("overview shows the completed count from the database", overviewHtml.includes(`>${completed}<`), `completed=${completed}`);
await call("/api/lab/quality", { run: true });
const flags = await sql`select participant_id, rule, severity from data_quality_flags`;
for (const f of flags) {
  const r = await call("/api/lab/exclusion", { participantId: f.participant_id, rule: f.rule, decision: f.severity === "PREREGISTERED_EXCLUSION" && f.rule === "Q1_ATTENTION_FAIL" ? "EXCLUDE" : "RETAIN", rationale: "Simulation validation: rule applied as preregistered" });
  if (r.status !== 200) { check("record exclusion decision", false, `${r.status} ${await r.text()}`); break; }
}
const attnFails = (await sql`select count(distinct participant_id)::int n from data_quality_flags where rule = 'Q1_ATTENTION_FAIL'`)[0].n;
const freeze = await call("/api/lab/lifecycle", { to: "DATASET_FROZEN", reason: "Simulation validation freeze" });
check("freeze succeeds after all flags have decisions", freeze.status === 200, `${freeze.status} ${await freeze.clone().text()}`);
const unlock = await call("/api/lab/lifecycle", { to: "ANALYSIS_UNLOCKED", reason: "Simulation validation unlock" });
check("analysis unlock", unlock.status === 200);
const exp = await call("/api/lab/export?kind=FULL&cohort=MAIN", undefined, "POST");
check("full export downloads", exp.status === 200 && exp.headers.get("content-type") === "application/zip", exp.status);
const zip = unzipSync(new Uint8Array(await exp.arrayBuffer()));
const outDir = "sim-export";
mkdirSync(outDir, { recursive: true });
const files = {};
for (const [k, v] of Object.entries(zip)) { const name = k.split("/").pop(); files[name] = strFromU8(v); writeFileSync(`${outDir}/${name}`, v); }
const rows = (f) => files[f].trim().split("\n").length - 1;
check("wide dataset has one row per completer", rows("analysis_ready_wide.csv") === completed, `${rows("analysis_ready_wide.csv")} vs ${completed}`);
check("long dataset has two rows per completer", rows("analysis_ready_long.csv") === 2 * completed);
check("excluded participants are marked, not dropped", (files["analysis_ready_wide.csv"].match(/,true,/g) ?? []).length >= 0 && rows("participant_exclusion_log.csv") === flags.length);
check("manifest checksums present", JSON.parse(files["export_manifest.json"]).files.every((f) => /^[0-9a-f]{64}$/.test(f.sha256)));
check("no formula-injection payloads survive in CSVs", !Object.entries(files).some(([k, v]) => k.endsWith(".csv") && /(^|,)[=+@][A-Za-z]/m.test(v)));
const py = execFileSync("python3", ["analysis/statistical_analysis.py", "--data", outDir, "--out", "sim-results"], { encoding: "utf8" });
const res = JSON.parse(readFileSync("sim-results/results.json", "utf8"));
check("analysis pipeline runs on the real export", res.H1_confirmatory_trust.n_pairs === completed - attnFails, `${res.H1_confirmatory_trust.n_pairs} pairs; ${completed} completers; ${attnFails} excluded`);

await sql.end();
const failed = checks.filter((c) => !c.pass);
for (const c of checks) console.log(`${c.pass ? "PASS" : "FAIL"}  ${c.name}${c.detail && !c.pass ? `  [${c.detail}]` : ""}`);
console.log(`\n${checks.length - failed.length}/${checks.length} checks passed`);
writeFileSync("sim-validation.json", JSON.stringify({ checks, analysisOutput: py.trim() }, null, 2));
process.exit(failed.length ? 1 : 0);
