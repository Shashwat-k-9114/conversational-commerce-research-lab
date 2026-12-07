# Data dictionary

Generated from `src/lib/server/dictionary.ts` (the export code refuses to emit undocumented columns). Every export also contains `data_dictionary.csv` and `codebook.md` generated from the same source.

## participants.csv

| Variable | Definition | Type | Units | Allowed values | Missing | Coding | Source | Purpose |
|---|---|---|---|---|---|---|---|---|
| `participant_id` | Random pseudonymous participant UUID | uuid |  |  | never missing |  | server | Linking records; carries no identity |
| `cohort` | Data partition | string |  | MAIN | PILOT | empty |  | server | Keeps pilot/test data out of the main dataset |
| `config_version_id` | Frozen configuration version the participant experienced | string |  |  | empty |  | server | Reproducibility |
| `source` | Sanitised recruitment source code | string |  | allow-listed codes | empty |  | server | Recruitment analytics |
| `campaign` | Sanitised campaign tag | string |  |  | empty |  | server | Recruitment analytics |
| `device_category` | Coarse device class from user agent | string |  | mobile | tablet | desktop | empty |  | user agent (not stored) | Device moderation/quality |
| `os_family` | Operating-system family | string |  |  | empty |  | user agent (not stored) | Technical quality |
| `browser_family` | Browser family | string |  |  | empty |  | user agent (not stored) | Technical quality |
| `viewport_category` | Viewport width bucket | string |  |  | empty |  | client | Layout quality |
| `browser_language` | Primary browser language tag | string |  |  | empty |  | client | Language eligibility check |
| `utc_offset_bucket` | Whole-hour UTC offset | string |  |  | empty |  | client | Coarse time zone |
| `stage` | Last stage reached | string |  |  | empty |  | server | Attrition analysis |
| `status` | Participation status | string |  | ACTIVE | COMPLETED | DECLINED | INELIGIBLE | ABANDONED | empty |  | server | Flow |
| `created_at` | Eligibility submitted | timestamp | ISO 8601 UTC |  | empty |  | server clock | Timing |
| `consented_at` | Consent recorded | timestamp | ISO 8601 UTC |  | empty |  | server clock | Timing |
| `completed_at` | Study completed | timestamp | ISO 8601 UTC |  | empty |  | server clock | Timing |
| `last_active_at` | Last server interaction | timestamp | ISO 8601 UTC |  | empty |  | server clock | Timing |

## eligibility_responses.csv

| Variable | Definition | Type | Units | Allowed values | Missing | Coding | Source | Purpose |
|---|---|---|---|---|---|---|---|---|
| `participant_id` | Random pseudonymous participant UUID | uuid |  |  | never missing |  | server | Linking records; carries no identity |
| `is_adult` | Self-reported 18+ | boolean |  | true | false | empty |  | participant | Eligibility |
| `understands_english` | Understands English | boolean |  | true | false | empty |  | participant | Eligibility |
| `shopped_online_last_12m` | Shopped online in last 12 months | boolean |  | true | false | empty |  | participant | Eligibility |
| `previously_participated` | Self-reported prior participation | boolean |  | true | false | empty |  | participant | Eligibility |
| `eligible` | All criteria met | boolean |  | true | false | empty |  | server | Eligibility |

## recruitment_sources.csv

| Variable | Definition | Type | Units | Allowed values | Missing | Coding | Source | Purpose |
|---|---|---|---|---|---|---|---|---|
| `code` | Source code | string |  |  | empty |  | server | Recruitment |
| `label` | Label | string |  |  | empty |  | server | Recruitment |
| `started` | Participants starting | integer |  |  | empty |  | server | Funnel |
| `consented` | Consented | integer |  |  | empty |  | server | Funnel |
| `completed` | Completed | integer |  |  | empty |  | server | Funnel |

## sequence_assignments.csv

| Variable | Definition | Type | Units | Allowed values | Missing | Coding | Source | Purpose |
|---|---|---|---|---|---|---|---|---|
| `participant_id` | Random pseudonymous participant UUID | uuid |  |  | never missing |  | server | Linking records; carries no identity |
| `sequence` | Counterbalancing sequence | category |  | A | B | C | D | never missing | See RANDOMISATION_METHOD.md | randomisation | Design factor |
| `slot` | Position in the cohort's allocation list (0-based) | integer |  |  | empty |  | server | Allocation audit |
| `block` | Permuted block number | integer |  |  | empty |  | server | Allocation audit |
| `first_condition` | Condition in period 1 | string |  | T | G | empty |  | server | Design |
| `first_task` | Task in period 1 | string |  |  | empty |  | server | Design |
| `second_condition` | Condition in period 2 | string |  | T | G | empty |  | server | Design |
| `second_task` | Task in period 2 | string |  |  | empty |  | server | Design |
| `assigned_at` | Assignment time | timestamp | ISO 8601 UTC |  | empty |  | server clock | Timing |

## experimental_sessions.csv

| Variable | Definition | Type | Units | Allowed values | Missing | Coding | Source | Purpose |
|---|---|---|---|---|---|---|---|---|
| `session_id` | Experimental session (one per period) UUID | uuid |  |  | never missing |  | server | Linking session-level records |
| `participant_id` | Random pseudonymous participant UUID | uuid |  |  | never missing |  | server | Linking records; carries no identity |
| `period` | Order position of the session | integer |  | 1 | 2 | never missing |  | randomisation | Order/carry-over factor |
| `condition` | Assistant condition | category |  | T (rule-based) | G (live LLM) | never missing |  | randomisation | Independent variable |
| `task_id` | Shopping task | category |  | T1_HEADPHONES | T2_SPEAKERS | never missing |  | randomisation | Counterbalanced task factor |
| `assistant_config_id` | Assistant version/model/prompt | string |  |  | empty |  | server | Reproducibility |
| `started_at` | Task shown | timestamp | ISO 8601 UTC |  | empty |  | server clock | Timing |
| `first_assistant_at` | First assistant reply | timestamp | ISO 8601 UTC |  | empty |  | server clock | Timing |
| `first_recommendation_at` | First recommendation | timestamp | ISO 8601 UTC |  | empty |  | server clock | Timing |
| `decided_at` | Final decision | timestamp | ISO 8601 UTC |  | empty |  | server clock | Timing |
| `questionnaire_started_at` | Questionnaire shown | timestamp | ISO 8601 UTC |  | empty |  | server clock | Timing |
| `questionnaire_completed_at` | Questionnaire submitted | timestamp | ISO 8601 UTC |  | empty |  | server clock | Timing |
| `participant_message_count` | Successful participant messages | integer |  |  | empty |  | server | Engagement |
| `assistant_message_count` | Assistant replies | integer |  |  | empty |  | server | Engagement |
| `decision_seconds` | decided_at − started_at (elapsed, not active) | integer | seconds |  | empty |  | server | Decision duration |

## questionnaire_items.csv

| Variable | Definition | Type | Units | Allowed values | Missing | Coding | Source | Purpose |
|---|---|---|---|---|---|---|---|---|
| `instrument_version` | Instrument version | string |  |  | empty |  | server | Reproducibility |
| `item_id` | Item identifier | string |  |  | empty |  | server | Linking |
| `construct` | Construct | string |  |  | empty |  | server | Scoring |
| `text` | Item wording shown | string |  |  | empty |  | server | Transparency |
| `scale` | Response options | string |  |  | empty |  | server | Scoring |
| `reverse` | Reverse-scored | boolean |  | true | false | empty |  | server | Scoring |
| `notes` | Conditional display rules | string |  |  | empty |  | server | Scoring |

## questionnaire_responses_raw.csv

| Variable | Definition | Type | Units | Allowed values | Missing | Coding | Source | Purpose |
|---|---|---|---|---|---|---|---|---|
| `participant_id` | Random pseudonymous participant UUID | uuid |  |  | never missing |  | server | Linking records; carries no identity |
| `session_id` | Experimental session (one per period) UUID | uuid |  |  | empty for FINAL block |  | server | Linking session-level records |
| `block` | Questionnaire block | string |  | POST_TASK | FINAL | empty |  | server | Linking |
| `instrument_version` | Instrument version | string |  |  | empty |  | server | Reproducibility |
| `item_id` | Item id | string |  |  | empty |  | server | Linking |
| `value` | Raw response as presented (NOT reverse-scored) | integer | scale points |  | empty |  | server | Raw data |
| `text_value` | Redacted free text | string |  |  | empty |  | server | Qualitative feedback |
| `presentation_order` | Order presented | integer |  |  | empty |  | server | Order effects |
| `answered_at` | Block submission time | timestamp | ISO 8601 UTC |  | empty |  | server clock | Timing |

## construct_scores.csv

| Variable | Definition | Type | Units | Allowed values | Missing | Coding | Source | Purpose |
|---|---|---|---|---|---|---|---|---|
| `participant_id` | Random pseudonymous participant UUID | uuid |  |  | never missing |  | server | Linking records; carries no identity |
| `session_id` | Experimental session (one per period) UUID | uuid |  |  | never missing |  | server | Linking session-level records |
| `condition` | Assistant condition | category |  | T (rule-based) | G (live LLM) | never missing |  | randomisation | Independent variable |
| `task_id` | Shopping task | category |  | T1_HEADPHONES | T2_SPEAKERS | never missing |  | randomisation | Counterbalanced task factor |
| `period` | Order position of the session | integer |  | 1 | 2 | never missing |  | randomisation | Order/carry-over factor |
| `trust_tias12` | PRIMARY: mean of 12 TIAS items, items 1–5 reverse-scored | number | 1–7 |  | empty |  | computed | Primary outcome |
| `trust_positive7` | Mean TIAS items 6–12 | number | 1–7 |  | empty |  | computed | Secondary |
| `distrust5_raw` | Mean TIAS items 1–5 (unreversed; higher = more distrust) | number | 1–7 |  | empty |  | computed | Secondary |
| `trust_stias3` | Mean of items 6, 10, 11 (S-TIAS) | number | 1–7 |  | empty |  | computed | Secondary |
| `purchase_intention3` | Mean pi01–pi03 | number | 1–7 |  | empty = no product selected (structural) |  | computed | Secondary |
| `decision_confidence` | conf01 | number | 1–7 |  | empty |  | computed | Exploratory |
| `attention_pass` | attn01 == 2 (period 2 only) | boolean |  | true | false | empty |  | computed | Preregistered exclusion |

## behavioural_events.csv

| Variable | Definition | Type | Units | Allowed values | Missing | Coding | Source | Purpose |
|---|---|---|---|---|---|---|---|---|
| `event_id` | Event UUID | uuid |  |  | never missing |  | server | Dedup |
| `participant_id` | Random pseudonymous participant UUID | uuid |  |  | never missing |  | server | Linking records; carries no identity |
| `session_id` | Experimental session (one per period) UUID | uuid |  |  | empty |  | server | Linking session-level records |
| `experiment_version` | Catalogue/experiment version | string |  |  | empty |  | server | Reproducibility |
| `condition` | Assistant condition | category |  | T (rule-based) | G (live LLM) | empty |  | randomisation | Independent variable |
| `task_id` | Shopping task | category |  | T1_HEADPHONES | T2_SPEAKERS | empty |  | randomisation | Counterbalanced task factor |
| `sequence` | Counterbalancing sequence | category |  | A | B | C | D | empty | See RANDOMISATION_METHOD.md | randomisation | Design factor |
| `event_type` | Event type (EVENT_TAXONOMY.md) | string |  |  | empty |  | server | Behaviour |
| `event_schema_version` | Event schema version | integer |  |  | empty |  | server | Reproducibility |
| `origin` | CLIENT (observed in browser) or SERVER (authoritative) | string |  | CLIENT | SERVER | empty |  | server | Provenance |
| `server_timestamp` | Received/created at | timestamp | ISO 8601 UTC |  | empty |  | server clock | Timing |
| `client_timestamp` | Browser clock at event (may drift) | timestamp | ISO 8601 UTC |  | empty |  | server clock | Timing |
| `client_sequence` | Per-page monotonic counter | integer |  |  | empty |  | server | Missing-event detection |
| `entity_type` | Entity type | string |  |  | empty |  | server | Linking |
| `entity_id` | Entity id | string |  |  | empty |  | server | Linking |
| `payload` | Validated JSON payload | string |  |  | empty |  | server | Behaviour |

## product_interactions.csv

| Variable | Definition | Type | Units | Allowed values | Missing | Coding | Source | Purpose |
|---|---|---|---|---|---|---|---|---|
| `participant_id` | Random pseudonymous participant UUID | uuid |  |  | never missing |  | server | Linking records; carries no identity |
| `session_id` | Experimental session (one per period) UUID | uuid |  |  | never missing |  | server | Linking session-level records |
| `condition` | Assistant condition | category |  | T (rule-based) | G (live LLM) | never missing |  | randomisation | Independent variable |
| `task_id` | Shopping task | category |  | T1_HEADPHONES | T2_SPEAKERS | never missing |  | randomisation | Counterbalanced task factor |
| `product_id` | Product | string |  |  | empty |  | server | Behaviour |
| `detail_views` | Detail opens | integer |  |  | empty |  | server | Information search |
| `dwell_ms` | Total detail dwell | integer | ms |  | empty |  | server | Information search |
| `compare_adds` | Added to comparison | integer |  |  | empty |  | server | Comparison |
| `basket_adds` | Added to basket | integer |  |  | empty |  | server | Provisional choice |
| `recommendation_clicks` | Clicked from a recommendation card | integer |  |  | empty |  | server | Engagement |
| `recommended` | Recommended at least once in session | boolean |  | true | false | empty |  | server | Exposure |

## product_selections.csv

| Variable | Definition | Type | Units | Allowed values | Missing | Coding | Source | Purpose |
|---|---|---|---|---|---|---|---|---|
| `session_id` | Experimental session (one per period) UUID | uuid |  |  | never missing |  | server | Linking session-level records |
| `participant_id` | Random pseudonymous participant UUID | uuid |  |  | never missing |  | server | Linking records; carries no identity |
| `condition` | Assistant condition | category |  | T (rule-based) | G (live LLM) | never missing |  | randomisation | Independent variable |
| `task_id` | Shopping task | category |  | T1_HEADPHONES | T2_SPEAKERS | never missing |  | randomisation | Counterbalanced task factor |
| `period` | Order position of the session | integer |  | 1 | 2 | never missing |  | randomisation | Order/carry-over factor |
| `product_id` | Selected product | string |  |  | empty |  | server | Choice |
| `no_selection` | Chose not to select | boolean |  | true | false | empty |  | server | Choice |
| `price_inr` | Notional price of selection | integer | INR (notional) |  | empty |  | server | Simulated spending |
| `within_budget` | Price ≤ task budget | boolean |  | true | false | empty |  | server | Choice quality |
| `was_recommended` | Selected product was recommended in this session | boolean |  | true | false | empty |  | server | Recommendation acceptance |
| `was_top_recommendation` | Selected product was ranked first in some recommendation | boolean |  | true | false | empty |  | server | Recommendation acceptance |
| `selection_changes` | Basket changes before final decision | integer |  |  | empty |  | server | Decision process |
| `task_fit` | Researcher-defined fit score of the selected product (never shown) | integer | 0–100 |  | empty |  | catalogue | Choice quality |
| `decided_at` | Decision time | timestamp | ISO 8601 UTC |  | empty |  | server clock | Timing |

## recommendations.csv

| Variable | Definition | Type | Units | Allowed values | Missing | Coding | Source | Purpose |
|---|---|---|---|---|---|---|---|---|
| `session_id` | Experimental session (one per period) UUID | uuid |  |  | never missing |  | server | Linking session-level records |
| `condition` | Assistant condition | category |  | T (rule-based) | G (live LLM) | never missing |  | randomisation | Independent variable |
| `task_id` | Shopping task | category |  | T1_HEADPHONES | T2_SPEAKERS | never missing |  | randomisation | Counterbalanced task factor |
| `message_id` | Assistant message UUID | uuid |  |  | never missing |  | server | Linking |
| `product_id` | Recommended product | string |  |  | empty |  | server | Exposure |
| `rank` | 1 = first-listed | integer |  |  | empty |  | server | Exposure |
| `created_at` | Shown at | timestamp | ISO 8601 UTC |  | empty |  | server clock | Timing |

## conversation_metrics.csv

| Variable | Definition | Type | Units | Allowed values | Missing | Coding | Source | Purpose |
|---|---|---|---|---|---|---|---|---|
| `session_id` | Experimental session (one per period) UUID | uuid |  |  | never missing |  | server | Linking session-level records |
| `participant_id` | Random pseudonymous participant UUID | uuid |  |  | never missing |  | server | Linking records; carries no identity |
| `condition` | Assistant condition | category |  | T (rule-based) | G (live LLM) | never missing |  | randomisation | Independent variable |
| `task_id` | Shopping task | category |  | T1_HEADPHONES | T2_SPEAKERS | never missing |  | randomisation | Counterbalanced task factor |
| `turn` | Turn number | integer |  |  | empty |  | server | Conversation structure |
| `role` | participant | assistant | string |  |  | empty |  | server | Conversation structure |
| `char_count` | Length | integer | characters |  | empty |  | server | Verbosity |
| `redaction_count` | Redactions applied | integer |  |  | empty |  | server | Privacy audit |
| `intent` | Rule-based intent (T only) | string |  |  | empty |  | server | Coverage |
| `latency_ms` | Request→reply wall time (T padded; see LLM_CONFIGURATION.md) | integer | ms |  | empty |  | server | Latency |
| `provider` | Provider | string |  |  | empty |  | server | Provenance |
| `model` | Model id | string |  |  | empty |  | server | Provenance |
| `prompt_version` | Prompt version | string |  |  | empty |  | server | Provenance |
| `input_tokens` | Input tokens | integer | tokens |  | empty |  | server | Cost/quota |
| `output_tokens` | Output tokens | integer | tokens |  | empty |  | server | Cost/quota |
| `retries` | Retries | integer |  |  | empty |  | server | Reliability |
| `error_class` | Error class if failed | string |  |  | empty |  | server | Reliability |
| `grounding_dropped` | Invalid product ids removed from model output | integer |  |  | empty |  | server | Grounding |

## technical_errors.csv

| Variable | Definition | Type | Units | Allowed values | Missing | Coding | Source | Purpose |
|---|---|---|---|---|---|---|---|---|
| `participant_id` | Random pseudonymous participant UUID | uuid |  |  | empty |  | server | Linking records; carries no identity |
| `session_id` | Experimental session (one per period) UUID | uuid |  |  | empty |  | server | Linking session-level records |
| `area` | Subsystem | string |  |  | empty |  | server | Reliability |
| `error_class` | Class | string |  |  | empty |  | server | Reliability |
| `detail` | Short message (no personal data) | string |  |  | empty |  | server | Debugging |
| `created_at` | When | timestamp | ISO 8601 UTC |  | empty |  | server clock | Timing |

## data_quality_flags.csv

| Variable | Definition | Type | Units | Allowed values | Missing | Coding | Source | Purpose |
|---|---|---|---|---|---|---|---|---|
| `participant_id` | Random pseudonymous participant UUID | uuid |  |  | never missing |  | server | Linking records; carries no identity |
| `rule` | Rule id (QUALITY_RULES) | string |  |  | empty |  | server | Data quality |
| `severity` | INFO | REVIEW | PREREGISTERED_EXCLUSION | string |  |  | empty |  | server | Data quality |
| `detail` | JSON detail | string |  |  | empty |  | server | Data quality |
| `created_at` | Flagged at | timestamp | ISO 8601 UTC |  | empty |  | server clock | Timing |

## participant_exclusion_log.csv

| Variable | Definition | Type | Units | Allowed values | Missing | Coding | Source | Purpose |
|---|---|---|---|---|---|---|---|---|
| `participant_id` | Random pseudonymous participant UUID | uuid |  |  | never missing |  | server | Linking records; carries no identity |
| `rule` | Rule | string |  |  | empty |  | server | Exclusion audit |
| `decision` | EXCLUDE | RETAIN | string |  |  | empty |  | server | Exclusion audit |
| `rationale` | Human rationale | string |  |  | empty |  | server | Exclusion audit |
| `created_at` | Decided at | timestamp | ISO 8601 UTC |  | empty |  | server clock | Timing |

## analysis_ready_long.csv

| Variable | Definition | Type | Units | Allowed values | Missing | Coding | Source | Purpose |
|---|---|---|---|---|---|---|---|---|
| `participant_id` | Random pseudonymous participant UUID | uuid |  |  | never missing |  | server | Linking records; carries no identity |
| `session_id` | Experimental session (one per period) UUID | uuid |  |  | never missing |  | server | Linking session-level records |
| `sequence` | Counterbalancing sequence | category |  | A | B | C | D | never missing | See RANDOMISATION_METHOD.md | randomisation | Design factor |
| `period` | Order position of the session | integer |  | 1 | 2 | never missing |  | randomisation | Order/carry-over factor |
| `condition` | Assistant condition | category |  | T (rule-based) | G (live LLM) | never missing |  | randomisation | Independent variable |
| `task_id` | Shopping task | category |  | T1_HEADPHONES | T2_SPEAKERS | never missing |  | randomisation | Counterbalanced task factor |
| `excluded` | Excluded by a recorded preregistered decision | boolean |  | true | false | empty |  | server | Analysis set |
| `trust_tias12` | Primary outcome | number | 1–7 |  | empty |  | computed | Primary |
| `trust_stias3` | S-TIAS | number | 1–7 |  | empty |  | computed | Secondary |
| `distrust5_raw` | Distrust cluster | number | 1–7 |  | empty |  | computed | Secondary |
| `purchase_intention3` | PI (structurally missing without a selection) | number | 1–7 |  | empty |  | computed | Secondary |
| `decision_confidence` | Exploratory | number | 1–7 |  | empty |  | computed | Exploratory |
| `selected_any` | Made a selection (not 'none') | boolean |  | true | false | empty |  | server | Behavioural secondary |
| `chose_recommended` | Selected a recommended product | boolean |  | true | false | empty |  | server | Behavioural secondary |
| `price_inr` | Simulated spend | integer | INR (notional) |  | empty |  | server | Behavioural |
| `task_fit` | Fit of chosen product | integer | 0–100 |  | empty |  | server | Choice quality |
| `messages` | Participant messages | integer |  |  | empty |  | server | Engagement |
| `decision_seconds` | Elapsed decision time | integer | seconds |  | empty |  | server | Process |

## analysis_ready_wide.csv

| Variable | Definition | Type | Units | Allowed values | Missing | Coding | Source | Purpose |
|---|---|---|---|---|---|---|---|---|
| `participant_id` | Random pseudonymous participant UUID | uuid |  |  | never missing |  | server | Linking records; carries no identity |
| `sequence` | Counterbalancing sequence | category |  | A | B | C | D | never missing | See RANDOMISATION_METHOD.md | randomisation | Design factor |
| `excluded` | Excluded by recorded preregistered decision | boolean |  | true | false | empty |  | server | Analysis set |
| `trust_tias12_T` | trust_tias12 in condition T | mixed |  |  | empty |  | computed | Paired analysis |
| `trust_stias3_T` | trust_stias3 in condition T | mixed |  |  | empty |  | computed | Paired analysis |
| `distrust5_raw_T` | distrust5_raw in condition T | mixed |  |  | empty |  | computed | Paired analysis |
| `purchase_intention3_T` | purchase_intention3 in condition T | mixed |  |  | empty |  | computed | Paired analysis |
| `decision_confidence_T` | decision_confidence in condition T | mixed |  |  | empty |  | computed | Paired analysis |
| `selected_any_T` | selected_any in condition T | mixed |  |  | empty |  | computed | Paired analysis |
| `chose_recommended_T` | chose_recommended in condition T | mixed |  |  | empty |  | computed | Paired analysis |
| `price_inr_T` | price_inr in condition T | mixed |  |  | empty |  | computed | Paired analysis |
| `task_fit_T` | task_fit in condition T | mixed |  |  | empty |  | computed | Paired analysis |
| `messages_T` | messages in condition T | mixed |  |  | empty |  | computed | Paired analysis |
| `decision_seconds_T` | decision_seconds in condition T | mixed |  |  | empty |  | computed | Paired analysis |
| `period_T` | period in condition T | mixed |  |  | empty |  | computed | Paired analysis |
| `task_id_T` | task_id in condition T | mixed |  |  | empty |  | computed | Paired analysis |
| `trust_tias12_G` | trust_tias12 in condition G | mixed |  |  | empty |  | computed | Paired analysis |
| `trust_stias3_G` | trust_stias3 in condition G | mixed |  |  | empty |  | computed | Paired analysis |
| `distrust5_raw_G` | distrust5_raw in condition G | mixed |  |  | empty |  | computed | Paired analysis |
| `purchase_intention3_G` | purchase_intention3 in condition G | mixed |  |  | empty |  | computed | Paired analysis |
| `decision_confidence_G` | decision_confidence in condition G | mixed |  |  | empty |  | computed | Paired analysis |
| `selected_any_G` | selected_any in condition G | mixed |  |  | empty |  | computed | Paired analysis |
| `chose_recommended_G` | chose_recommended in condition G | mixed |  |  | empty |  | computed | Paired analysis |
| `price_inr_G` | price_inr in condition G | mixed |  |  | empty |  | computed | Paired analysis |
| `task_fit_G` | task_fit in condition G | mixed |  |  | empty |  | computed | Paired analysis |
| `messages_G` | messages in condition G | mixed |  |  | empty |  | computed | Paired analysis |
| `decision_seconds_G` | decision_seconds in condition G | mixed |  |  | empty |  | computed | Paired analysis |
| `period_G` | period in condition G | mixed |  |  | empty |  | computed | Paired analysis |
| `task_id_G` | task_id in condition G | mixed |  |  | empty |  | computed | Paired analysis |
| `pref01` | Preferred assistant: 1 first, 2 second, 0 none | integer |  |  | empty |  | participant | Preference |
| `preferred_condition` | pref01 recoded to condition | string |  | T | G | none | empty |  | server | Preference |
| `useful_condition` | useful01 recoded to condition | string |  | T | G | same | empty |  | server | Comparative usefulness |
| `manipulation_check` | mc01 recoded: which seemed generative | string |  | T | G | both | neither | not_sure | empty |  | server | Manipulation check |
| `age_bracket` | Age bracket | string |  |  | empty |  | participant | Sample description |
| `gender` | Gender (optional) | string |  |  | empty |  | participant | Sample description |
| `country` | Country | string |  |  | empty |  | participant | Sample description |
| `genai_use_freq` | Generative AI use frequency | string |  |  | empty |  | participant | Moderator (exploratory) |
| `chatbot_use_freq` | Chatbot use frequency | string |  |  | empty |  | participant | Moderator (exploratory) |
| `ai_familiarity` | AI familiarity 1–7 | integer |  |  | empty |  | participant | Moderator (exploratory) |
| `tech_confidence` | Technology confidence 1–7 | integer |  |  | empty |  | participant | Moderator (exploratory) |
