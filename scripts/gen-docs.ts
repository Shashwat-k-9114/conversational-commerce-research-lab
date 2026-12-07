// Regenerates docs/DATA_DICTIONARY.md and docs/EVENT_TAXONOMY.md from the source of truth in code.
// Run: node --experimental-strip-types scripts/gen-docs.ts
import { writeFileSync } from "node:fs";
import { DICTIONARY } from "../src/lib/server/dictionary.ts";
import { CLIENT_EVENTS, SERVER_EVENTS, EVENT_PURPOSE, EVENT_SCHEMA_VERSION } from "../src/lib/events.ts";

const dd = ["# Data dictionary", "", "Generated from `src/lib/server/dictionary.ts` (the export code refuses to emit undocumented columns). Every export also contains `data_dictionary.csv` and `codebook.md` generated from the same source.", ""];
for (const [file, vars] of Object.entries(DICTIONARY)) {
  dd.push(`## ${file}`, "", "| Variable | Definition | Type | Units | Allowed values | Missing | Coding | Source | Purpose |", "|---|---|---|---|---|---|---|---|---|");
  for (const v of vars) dd.push(`| \`${v.v}\` | ${v.def} | ${v.type} | ${v.units ?? ""} | ${v.allowed ?? ""} | ${v.missing ?? "never missing"} | ${v.coding ?? ""} | ${v.source} | ${v.purpose} |`);
  dd.push("");
}
writeFileSync("docs/DATA_DICTIONARY.md", dd.join("\n"));

const et = ["# Event taxonomy", "", `Schema version ${EVENT_SCHEMA_VERSION}. Defined in \`src/lib/events.ts\`. Client events are validated with strict Zod schemas (unknown types/fields rejected, ≤ 2 KB payload, ≤ 50 per batch, idempotency key per event). Server events are written only by server code at authoritative state changes.`, "",
  "Common envelope (stored in `behavioural_events`): event_id, participant_id, session_id, experiment_version, condition, task_id, sequence (all attached server-side), event_type, event_schema_version, origin (CLIENT|SERVER), server_timestamp, client_timestamp, client_sequence, entity_type, entity_id, validated payload, idempotency_key.", "",
  "**Observed vs inferred.** Every stored event is an observation. Derived classifications (e.g. 'recommendation acceptance' = final selection is a recommended product; dwell time totals) are computed only in exports and documented in the data dictionary.", "",
  "**Never collected:** keystrokes, clipboard, mouse movement, screen recordings, search query text (only its length), anything outside the study app.", "",
  "## Client events", "", "| Event | Payload fields | Purpose |", "|---|---|---|"];
for (const [k, s] of Object.entries(CLIENT_EVENTS)) et.push(`| \`${k}\` | ${Object.keys((s as unknown as { shape: Record<string, unknown> }).shape).join(", ")} | ${EVENT_PURPOSE[k as keyof typeof EVENT_PURPOSE]} |`);
et.push("", "## Server events", "", "| Event | Purpose |", "|---|---|");
for (const k of SERVER_EVENTS) et.push(`| \`${k}\` | ${EVENT_PURPOSE[k]} |`);
writeFileSync("docs/EVENT_TAXONOMY.md", et.join("\n") + "\n");
console.log("generated");
