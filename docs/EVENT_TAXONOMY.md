# Event taxonomy

Schema version 1. Defined in `src/lib/events.ts`. Client events are validated with strict Zod schemas (unknown types/fields rejected, ≤ 2 KB payload, ≤ 50 per batch, idempotency key per event). Server events are written only by server code at authoritative state changes.

Common envelope (stored in `behavioural_events`): event_id, participant_id, session_id, experiment_version, condition, task_id, sequence (all attached server-side), event_type, event_schema_version, origin (CLIENT|SERVER), server_timestamp, client_timestamp, client_sequence, entity_type, entity_id, validated payload, idempotency_key.

**Observed vs inferred.** Every stored event is an observation. Derived classifications (e.g. 'recommendation acceptance' = final selection is a recommended product; dwell time totals) are computed only in exports and documented in the data dictionary.

**Never collected:** keystrokes, clipboard, mouse movement, screen recordings, search query text (only its length), anything outside the study app.

## Client events

| Event | Payload fields | Purpose |
|---|---|---|
| `product_impression` | productIds, surface | Recommendation/catalogue exposure: which products were visible (observed). |
| `product_detail_open` | productId, from | Information search depth: product inspections (observed). |
| `product_detail_close` | productId, dwellMs | Dwell time on a product's details (observed, elapsed). |
| `search` | queryLength, results | Search use; only query LENGTH is stored, never the text. |
| `filter_change` | filter, value | Filter use (observed). |
| `sort_change` | sort | Sort use (observed). |
| `compare_add` | productId | Comparison behaviour (observed). |
| `compare_remove` | productId | Comparison behaviour (observed). |
| `compare_open` | productIds | Comparison behaviour, order of compared products (observed). |
| `basket_add` | productId | Provisional choice before the final decision (observed). |
| `basket_remove` | productId | Provisional choice changes (observed). |
| `recommendation_click` | productId, rank, turn | Engagement with assistant recommendation cards (observed). |
| `chat_panel` | state | Assistant panel engagement on mobile (observed). |
| `visibility` | state | Inactivity/away intervals to separate elapsed from active time. |
| `page_view` | stage | Stage reached, for attrition analysis. |

## Server events

| Event | Purpose |
|---|---|
| `participant_created` | Funnel: started eligibility. |
| `eligibility_submitted` | Funnel: eligibility outcome. |
| `consent_recorded` | Consent audit trail. |
| `baseline_submitted` | Funnel. |
| `sequence_assigned` | Randomisation audit trail. |
| `enrolment_waitlisted` | Capacity control audit trail. |
| `task_started` | Session timing (server-authoritative). |
| `participant_message` | Conversation metrics (length/turn; text only if retention consented). |
| `assistant_message` | Conversation metrics, latency, model metadata. |
| `assistant_error` | Technical failure rates by condition. |
| `recommendation_shown` | Recommendation exposure (server-authoritative). |
| `selection_final` | Primary behavioural outcome (server-authoritative). |
| `questionnaire_submitted` | Funnel + timing. |
| `study_completed` | Funnel. |
| `withdrawn` | Withdrawal audit (the participant's research data are then deleted). |
