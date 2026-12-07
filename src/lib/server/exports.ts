/**
 * Research export package. Kinds:
 *  - OPERATIONAL: any time; no outcome data (no questionnaire values, no selections, no condition-level behaviour).
 *  - FULL: only in DATASET_FROZEN / ANALYSIS_UNLOCKED; everything, raw and analysis-ready, separated.
 * Cohorts are never mixed in one package (MAIN or PILOT). Each file is SHA-256 checksummed.
 */
import { readFile } from "node:fs/promises";
import path from "node:path";
import { sql } from "drizzle-orm";
import { strToU8, zipSync } from "fflate";
import { db, schema } from "@/lib/db";
import { findProduct } from "@/lib/catalogue";
import { FINAL_ITEMS, postTaskItems, scorePostTask, type Item } from "@/lib/questionnaire";
import { outcomeExportAllowed } from "@/lib/lifecycle";
import { EVENT_PURPOSE } from "@/lib/events";
import { DICTIONARY, dictionaryCsvRows } from "./dictionary";
import { audit, getExperiment } from "./ops";
import { configBundle } from "./lab";
import { sha256, toCsv } from "./security";
import { StudyError } from "./participant";
import type { Researcher } from "./auth";

type Row = Record<string, unknown>;
const q = async (s: ReturnType<typeof sql>) => (await db().execute<Row>(s)) as unknown as Row[];

function checkColumns(file: string, rows: Row[], cols: string[]) {
  const documented = new Set((DICTIONARY[file] ?? []).map((v) => v.v));
  const undocumented = cols.filter((c) => !documented.has(c));
  if (undocumented.length) throw new Error(`Export column(s) not in data dictionary for ${file}: ${undocumented.join(", ")}`);
  return toCsv(rows, cols);
}

function itemRows(): Row[] {
  const describe = (version: string, i: Item, notes: string) => ({
    instrument_version: version, item_id: i.id, construct: i.construct, text: i.text,
    scale: i.kind === "likert" ? `${i.scale.min}-${i.scale.max} (${Object.entries(i.scale.anchors).map(([k, v]) => `${k}=${v}`).join("; ")})`
      : i.kind === "choice" ? i.options.map((o) => `${o.value}=${o.label}`).join("; ") : `free text ≤ ${i.maxLength}`,
    reverse: i.kind === "likert" ? Boolean(i.reverse) : false, notes,
  });
  return [
    ...postTaskItems(2, true).map((i) => describe("post-v1", i, i.kind === "likert" && i.onlyPeriod ? `period ${i.onlyPeriod} only` : i.kind === "likert" && i.requiresSelection ? "only when a product was selected" : "")),
    ...FINAL_ITEMS.map((i) => describe("final-v1", i, "")),
  ];
}

export async function buildExport(r: Researcher, kind: "OPERATIONAL" | "FULL", cohort: "MAIN" | "PILOT") {
  const exp = await getExperiment();
  if (kind === "FULL" && cohort === "MAIN" && !outcomeExportAllowed(exp.lifecycleState)) {
    throw new StudyError(403, "BLINDED", "Outcome data can be exported only after the dataset is frozen.");
  }
  const files: Record<string, string> = {};
  const P = sql`p.cohort = ${cohort}`;

  const participants = await q(sql`select p.id as participant_id, p.cohort, p.config_version_id, p.source, p.campaign, p.device_category, p.os_family, p.browser_family,
    p.viewport_category, p.browser_language, p.utc_offset_bucket, p.stage, p.status, p.created_at, p.consented_at, p.completed_at, p.last_active_at
    from participants p where ${P} order by p.created_at`);
  const cols = (f: string) => DICTIONARY[f]!.map((v) => v.v);
  files["participants.csv"] = checkColumns("participants.csv", participants, cols("participants.csv"));
  files["eligibility_responses.csv"] = checkColumns("eligibility_responses.csv", await q(sql`select e.participant_id, e.is_adult, e.understands_english, e.shopped_online_last_12m, e.previously_participated, e.eligible from eligibility_responses e join participants p on p.id = e.participant_id where ${P}`), cols("eligibility_responses.csv"));
  files["recruitment_sources.csv"] = checkColumns("recruitment_sources.csv", await q(sql`select s.code, s.label, count(p.id)::int as started, count(p.consented_at)::int as consented, count(*) filter (where p.status = 'COMPLETED')::int as completed from recruitment_sources s left join participants p on p.source = s.code and ${P} group by s.code, s.label order by s.code`), cols("recruitment_sources.csv"));
  files["sequence_assignments.csv"] = checkColumns("sequence_assignments.csv", await q(sql`select a.participant_id, a.sequence, a.slot, a.block, a.first_condition, a.first_task, a.second_condition, a.second_task, a.assigned_at from sequence_assignments a join participants p on p.id = a.participant_id where ${P} order by a.slot`), cols("sequence_assignments.csv"));
  files["experimental_sessions.csv"] = checkColumns("experimental_sessions.csv", await q(sql`select s.id as session_id, s.participant_id, s.period, s.condition, s.task_id, s.assistant_config_id, s.started_at, s.first_assistant_at, s.first_recommendation_at, s.decided_at, s.questionnaire_started_at, s.questionnaire_completed_at, s.participant_message_count, s.assistant_message_count, extract(epoch from s.decided_at - s.started_at)::int as decision_seconds from experimental_sessions s join participants p on p.id = s.participant_id where ${P} order by s.started_at`), cols("experimental_sessions.csv"));
  files["technical_errors.csv"] = checkColumns("technical_errors.csv", await q(sql`select e.participant_id, e.session_id, e.area, e.error_class, e.detail, e.created_at from technical_errors e left join participants p on p.id = e.participant_id where p.id is null or ${P} order by e.created_at`), cols("technical_errors.csv"));
  files["data_quality_flags.csv"] = checkColumns("data_quality_flags.csv", await q(sql`select f.participant_id, f.rule, f.severity, f.detail, f.created_at from data_quality_flags f join participants p on p.id = f.participant_id where ${P}`), cols("data_quality_flags.csv"));
  files["participant_exclusion_log.csv"] = checkColumns("participant_exclusion_log.csv", await q(sql`select e.participant_id, e.rule, e.decision, e.rationale, e.created_at from participant_exclusions e join participants p on p.id = e.participant_id where ${P} order by e.created_at`), cols("participant_exclusion_log.csv"));
  files["questionnaire_items.csv"] = checkColumns("questionnaire_items.csv", itemRows(), cols("questionnaire_items.csv"));

  if (kind === "FULL") {
    const raw = await q(sql`select r.participant_id, r.session_id, r.block, r.instrument_version, r.item_id, r.value, r.text_value, r.presentation_order, r.answered_at from questionnaire_responses r join participants p on p.id = r.participant_id where ${P} order by r.participant_id, r.block, r.presentation_order`);
    files["questionnaire_responses_raw.csv"] = checkColumns("questionnaire_responses_raw.csv", raw, cols("questionnaire_responses_raw.csv"));
    const sessions = await q(sql`select s.id, s.participant_id, s.condition, s.task_id, s.period, s.participant_message_count, extract(epoch from s.decided_at - s.started_at)::int as decision_seconds, a.sequence from experimental_sessions s join participants p on p.id = s.participant_id join sequence_assignments a on a.participant_id = s.participant_id where ${P}`);
    const bySession = new Map<string, Record<string, number | null>>();
    for (const x of raw) if (x.session_id) { const m = bySession.get(String(x.session_id)) ?? {}; m[String(x.item_id)] = x.value === null ? null : Number(x.value); bySession.set(String(x.session_id), m); }
    const scores = sessions.map((s) => ({ participant_id: s.participant_id, session_id: s.id, condition: s.condition, task_id: s.task_id, period: s.period, ...scorePostTask(bySession.get(String(s.id)) ?? {}) }));
    files["construct_scores.csv"] = checkColumns("construct_scores.csv", scores, cols("construct_scores.csv"));

    const sel = await q(sql`select x.session_id, s.participant_id, s.condition, s.task_id, s.period, x.product_id, x.no_selection, x.price_inr, x.within_budget, x.was_recommended, x.was_top_recommendation, x.selection_changes, x.decided_at from selections x join experimental_sessions s on s.id = x.session_id join participants p on p.id = s.participant_id where ${P}`);
    const selRows: Row[] = sel.map((x) => ({ ...x, task_fit: x.product_id ? findProduct(String(x.product_id))?.fit ?? null : null }));
    files["product_selections.csv"] = checkColumns("product_selections.csv", selRows, cols("product_selections.csv"));
    files["recommendations.csv"] = checkColumns("recommendations.csv", await q(sql`select r.session_id, s.condition, s.task_id, r.message_id, r.product_id, r.rank, r.created_at from recommendations r join experimental_sessions s on s.id = r.session_id join participants p on p.id = s.participant_id where ${P} order by r.created_at`), cols("recommendations.csv"));
    files["conversation_metrics.csv"] = checkColumns("conversation_metrics.csv", await q(sql`select m.session_id, s.participant_id, s.condition, s.task_id, m.turn, m.role, m.char_count, m.redaction_count, m.intent, m.latency_ms, m.provider, m.model, m.prompt_version, m.input_tokens, m.output_tokens, m.retries, m.error_class, m.grounding_dropped from conversation_messages m join experimental_sessions s on s.id = m.session_id join participants p on p.id = s.participant_id where ${P} order by s.id, m.turn, m.created_at`), cols("conversation_metrics.csv"));
    const events = await q(sql`select e.id as event_id, e.participant_id, e.session_id, e.experiment_version, e.condition, e.task_id, e.sequence, e.event_type, e.event_schema_version, e.origin, e.server_timestamp, e.client_timestamp, e.client_sequence, e.entity_type, e.entity_id, e.payload from behavioural_events e join participants p on p.id = e.participant_id where ${P} order by e.participant_id, e.server_timestamp`);
    files["behavioural_events.csv"] = checkColumns("behavioural_events.csv", events, cols("behavioural_events.csv"));
    const inter = await q(sql`
      with ev as (select e.participant_id, e.session_id, coalesce(e.payload->>'productId', '') as product_id, e.event_type, e.payload from behavioural_events e join participants p on p.id = e.participant_id where ${P} and e.session_id is not null and e.payload ? 'productId')
      select ev.participant_id, ev.session_id, s.condition, s.task_id, ev.product_id,
        count(*) filter (where event_type = 'product_detail_open')::int as detail_views,
        coalesce(sum((payload->>'dwellMs')::int) filter (where event_type = 'product_detail_close'), 0)::int as dwell_ms,
        count(*) filter (where event_type = 'compare_add')::int as compare_adds,
        count(*) filter (where event_type = 'basket_add')::int as basket_adds,
        count(*) filter (where event_type = 'recommendation_click')::int as recommendation_clicks,
        exists (select 1 from recommendations r where r.session_id = ev.session_id and r.product_id = ev.product_id) as recommended
      from ev join experimental_sessions s on s.id = ev.session_id group by 1,2,3,4,5`);
    files["product_interactions.csv"] = checkColumns("product_interactions.csv", inter, cols("product_interactions.csv"));
    const consentedRetention = await q(sql`select count(*)::int as n from conversation_messages m join experimental_sessions s on s.id = m.session_id join participants p on p.id = s.participant_id where ${P} and m.content_redacted is not null`);
    if (Number(consentedRetention[0]?.n ?? 0) > 0) {
      const logs = await q(sql`select s.participant_id, m.session_id, s.condition, s.task_id, m.turn, m.role, m.content_redacted from conversation_messages m join experimental_sessions s on s.id = m.session_id join participants p on p.id = s.participant_id where ${P} and m.content_redacted is not null order by m.session_id, m.turn, m.created_at`);
      files["conversation_logs_redacted.jsonl"] = logs.map((l) => JSON.stringify(l)).join("\n") + "\n";
    }

    // Analysis-ready datasets (long = session level, wide = participant level)
    const excluded = new Set((await q(sql`select distinct e.participant_id from participant_exclusions e join participants p on p.id = e.participant_id where ${P} and e.decision = 'EXCLUDE'`)).map((x) => String(x.participant_id)));
    const completed = new Set((await q(sql`select id from participants p where ${P} and status = 'COMPLETED'`)).map((x) => String(x.id)));
    const selBy = new Map(selRows.map((x) => [String(x.session_id), x]));
    const long = sessions.filter((s) => completed.has(String(s.participant_id))).map((s) => {
      const sc = scorePostTask(bySession.get(String(s.id)) ?? {});
      const x = selBy.get(String(s.id));
      return {
        participant_id: s.participant_id, session_id: s.id, sequence: s.sequence, period: s.period, condition: s.condition, task_id: s.task_id,
        excluded: excluded.has(String(s.participant_id)), trust_tias12: sc.trust_tias12, trust_stias3: sc.trust_stias3, distrust5_raw: sc.distrust5_raw,
        purchase_intention3: sc.purchase_intention3, decision_confidence: sc.decision_confidence, selected_any: x ? !x.no_selection : null,
        chose_recommended: x ? Boolean(x.was_recommended) : null, price_inr: x?.price_inr ?? null, task_fit: x?.task_fit ?? null,
        messages: s.participant_message_count, decision_seconds: s.decision_seconds,
      };
    });
    files["analysis_ready_long.csv"] = checkColumns("analysis_ready_long.csv", long, cols("analysis_ready_long.csv"));
    const finals = await q(sql`select r.participant_id, r.item_id, r.value from questionnaire_responses r join participants p on p.id = r.participant_id where ${P} and r.block = 'FINAL'`);
    const base = await q(sql`select b.participant_id, b.answers from baseline_responses b join participants p on p.id = b.participant_id where ${P}`);
    const baseBy = new Map(base.map((b) => [String(b.participant_id), b.answers as Record<string, unknown>]));
    const wide = [...new Set(long.map((l) => String(l.participant_id)))].map((pid) => {
      const rows = long.filter((l) => String(l.participant_id) === pid);
      const out: Row = { participant_id: pid, sequence: rows[0]?.sequence, excluded: excluded.has(pid) };
      for (const c of ["T", "G"]) {
        const r = rows.find((x) => x.condition === c);
        for (const m of ["trust_tias12", "trust_stias3", "distrust5_raw", "purchase_intention3", "decision_confidence", "selected_any", "chose_recommended", "price_inr", "task_fit", "messages", "decision_seconds", "period", "task_id"]) out[`${m}_${c}`] = r ? (r as Row)[m] : null;
      }
      const f = (id: string) => finals.find((x) => String(x.participant_id) === pid && x.item_id === id)?.value as number | undefined;
      const firstCond = rows.find((x) => Number(x.period) === 1)?.condition as string | undefined;
      const secondCond = rows.find((x) => Number(x.period) === 2)?.condition as string | undefined;
      const toCond = (v: number | undefined, zero: string) => v === 1 ? firstCond : v === 2 ? secondCond : v === 0 ? zero : null;
      const mc = f("mc01");
      out.pref01 = f("pref01") ?? null;
      out.preferred_condition = toCond(f("pref01"), "none");
      out.useful_condition = toCond(f("useful01"), "same");
      out.manipulation_check = mc === 1 ? firstCond : mc === 2 ? secondCond : mc === 3 ? "both" : mc === 4 ? "neither" : mc === 0 ? "not_sure" : null;
      const b = baseBy.get(pid) ?? {};
      out.age_bracket = b.ageBracket ?? null; out.gender = b.gender ?? null; out.country = b.country ?? null;
      out.genai_use_freq = b.genAiUseFreq ?? null; out.chatbot_use_freq = b.chatbotUseFreq ?? null; out.ai_familiarity = b.aiFamiliarity ?? null; out.tech_confidence = b.techConfidence ?? null;
      return out;
    });
    files["analysis_ready_wide.csv"] = checkColumns("analysis_ready_wide.csv", wide, cols("analysis_ready_wide.csv"));
    for (const f of ["statistical_analysis.py", "requirements.txt"]) {
      try { files[f === "requirements.txt" ? "analysis_environment_requirements.txt" : f] = await readFile(path.join(process.cwd(), "analysis", f), "utf8"); } catch { /* optional in dev */ }
    }
  }

  files["data_dictionary.csv"] = toCsv(dictionaryCsvRows());
  files["codebook.md"] = codebook();
  files["experiment_manifest.json"] = JSON.stringify({ experiment: exp.id, title: exp.title, lifecycleState: exp.lifecycleState, cohort, config: configBundle(),
    ethics: { status: exp.ethicsStatus, reference: exp.ethicsReference }, preregistration: exp.preregistrationUrl, generatedAt: new Date().toISOString() }, null, 2);
  files["README.md"] = readme(kind, cohort, exp.lifecycleState);
  const manifest = Object.entries(files).map(([name, content]) => ({ name, sha256: sha256(content), bytes: Buffer.byteLength(content), rows: name.endsWith(".csv") ? Math.max(0, content.split("\n").length - 2) : null }));
  files["export_manifest.json"] = JSON.stringify({ kind, cohort, lifecycleState: exp.lifecycleState, generatedAt: new Date().toISOString(), files: manifest }, null, 2);
  await db().insert(schema.exportManifests).values({ researcherId: r.id, kind, lifecycleState: exp.lifecycleState, files: manifest });
  await audit(r.id, "EXPORT", `${kind}:${cohort}`, { files: manifest.length });
  const zip = zipSync(Object.fromEntries(Object.entries(files).map(([k, v]) => [`cclab-${cohort.toLowerCase()}-${kind.toLowerCase()}/${k}`, strToU8(v)])), { level: 6 });
  return { zip, name: `cclab-${cohort.toLowerCase()}-${kind.toLowerCase()}-${new Date().toISOString().slice(0, 10)}.zip` };
}

function codebook() {
  const lines = ["# Codebook", "", "Generated from the application's data dictionary and event taxonomy.", ""];
  for (const [file, vars] of Object.entries(DICTIONARY)) {
    lines.push(`## ${file}`, "", "| Variable | Definition | Type | Units / allowed | Missing | Source | Purpose |", "|---|---|---|---|---|---|---|");
    for (const v of vars) lines.push(`| ${v.v} | ${v.def} | ${v.type} | ${[v.units, v.allowed].filter(Boolean).join("; ")} | ${v.missing ?? "never missing"} | ${v.source} | ${v.purpose} |`);
    lines.push("");
  }
  lines.push("## Event types", "", "| Event | Purpose |", "|---|---|", ...Object.entries(EVENT_PURPOSE).map(([k, v]) => `| ${k} | ${v} |`), "");
  return lines.join("\n");
}

function readme(kind: string, cohort: string, state: string) {
  return `# Conversational Commerce Research Lab — ${cohort} ${kind} export

Lifecycle state at export: ${state}. Generated ${new Date().toISOString()}.

- Raw files (\`*_raw.csv\`, \`behavioural_events.csv\`, \`conversation_metrics.csv\`) are exactly as recorded.
- Derived files (\`construct_scores.csv\`, \`analysis_ready_*.csv\`, \`product_interactions.csv\`) are computed by the export code; the rules are in \`codebook.md\` and \`experiment_manifest.json\`.
- Choices are **simulated**: prices are notional and nothing was purchased. Do not describe selections as purchases.
- Each session is one of two repeated measures from the same participant; analyse paired/clustered.
- ${kind === "OPERATIONAL" ? "This OPERATIONAL package deliberately contains no outcome data (blinding)." : "Run `python statistical_analysis.py --data .` (see analysis_environment_requirements.txt) to produce results_tables.xlsx and publication_figures/. Those outputs are generated locally, not by the website."}
- Verify file integrity against \`export_manifest.json\` (SHA-256).
`;
}
