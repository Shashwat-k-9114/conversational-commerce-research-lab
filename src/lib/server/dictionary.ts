/**
 * Data dictionary for every exported variable. Columns: file, variable, definition, type, units,
 * allowed values, missing representation, coding, collection source, scientific purpose.
 * The export refuses to emit a column that is not documented here (see exports.ts).
 */
export interface Var { v: string; def: string; type: string; units?: string; allowed?: string; missing?: string; coding?: string; source: string; purpose: string }

const PID: Var = { v: "participant_id", def: "Random pseudonymous participant UUID", type: "uuid", source: "server", purpose: "Linking records; carries no identity" };
const SID: Var = { v: "session_id", def: "Experimental session (one per period) UUID", type: "uuid", source: "server", purpose: "Linking session-level records" };
const COND: Var = { v: "condition", def: "Assistant condition", type: "category", allowed: "T (rule-based) | G (live LLM)", source: "randomisation", purpose: "Independent variable" };
const TASK: Var = { v: "task_id", def: "Shopping task", type: "category", allowed: "T1_HEADPHONES | T2_SPEAKERS", source: "randomisation", purpose: "Counterbalanced task factor" };
const PERIOD: Var = { v: "period", def: "Order position of the session", type: "integer", allowed: "1 | 2", source: "randomisation", purpose: "Order/carry-over factor" };
const SEQ: Var = { v: "sequence", def: "Counterbalancing sequence", type: "category", allowed: "A | B | C | D", coding: "See RANDOMISATION_METHOD.md", source: "randomisation", purpose: "Design factor" };
const TS = (v: string, def: string, purpose = "Timing"): Var => ({ v, def, type: "timestamp", units: "ISO 8601 UTC", missing: "empty", source: "server clock", purpose });
const N = (v: string, def: string, purpose: string, units?: string, source = "server"): Var => ({ v, def, type: "integer", units, missing: "empty", source, purpose });
const B = (v: string, def: string, purpose: string, source = "server"): Var => ({ v, def, type: "boolean", allowed: "true | false", missing: "empty", source, purpose });
const T = (v: string, def: string, purpose: string, allowed?: string, source = "server"): Var => ({ v, def, type: "string", allowed, missing: "empty", source, purpose });

export const DICTIONARY: Record<string, Var[]> = {
  "participants.csv": [PID,
    T("cohort", "Data partition", "Keeps pilot/test data out of the main dataset", "MAIN | PILOT"),
    T("config_version_id", "Frozen configuration version the participant experienced", "Reproducibility"),
    T("source", "Sanitised recruitment source code", "Recruitment analytics", "allow-listed codes"),
    T("campaign", "Sanitised campaign tag", "Recruitment analytics"),
    T("device_category", "Coarse device class from user agent", "Device moderation/quality", "mobile | tablet | desktop", "user agent (not stored)"),
    T("os_family", "Operating-system family", "Technical quality", undefined, "user agent (not stored)"),
    T("browser_family", "Browser family", "Technical quality", undefined, "user agent (not stored)"),
    T("viewport_category", "Viewport width bucket", "Layout quality", undefined, "client"),
    T("browser_language", "Primary browser language tag", "Language eligibility check", undefined, "client"),
    T("utc_offset_bucket", "Whole-hour UTC offset", "Coarse time zone", undefined, "client"),
    T("stage", "Last stage reached", "Attrition analysis"), T("status", "Participation status", "Flow", "ACTIVE | COMPLETED | DECLINED | INELIGIBLE | ABANDONED"),
    TS("created_at", "Eligibility submitted"), TS("consented_at", "Consent recorded"), TS("completed_at", "Study completed"), TS("last_active_at", "Last server interaction")],
  "eligibility_responses.csv": [PID, B("is_adult", "Self-reported 18+", "Eligibility", "participant"), B("understands_english", "Understands English", "Eligibility", "participant"),
    B("shopped_online_last_12m", "Shopped online in last 12 months", "Eligibility", "participant"), B("previously_participated", "Self-reported prior participation", "Eligibility", "participant"),
    B("eligible", "All criteria met", "Eligibility")],
  "recruitment_sources.csv": [T("code", "Source code", "Recruitment"), T("label", "Label", "Recruitment"), N("started", "Participants starting", "Funnel"), N("consented", "Consented", "Funnel"), N("completed", "Completed", "Funnel")],
  "sequence_assignments.csv": [PID, SEQ, N("slot", "Position in the cohort's allocation list (0-based)", "Allocation audit"), N("block", "Permuted block number", "Allocation audit"),
    T("first_condition", "Condition in period 1", "Design", "T | G"), T("first_task", "Task in period 1", "Design"), T("second_condition", "Condition in period 2", "Design", "T | G"), T("second_task", "Task in period 2", "Design"), TS("assigned_at", "Assignment time")],
  "experimental_sessions.csv": [SID, PID, PERIOD, COND, TASK, T("assistant_config_id", "Assistant version/model/prompt", "Reproducibility"),
    TS("started_at", "Task shown"), TS("first_assistant_at", "First assistant reply"), TS("first_recommendation_at", "First recommendation"), TS("decided_at", "Final decision"),
    TS("questionnaire_started_at", "Questionnaire shown"), TS("questionnaire_completed_at", "Questionnaire submitted"),
    N("participant_message_count", "Successful participant messages", "Engagement"), N("assistant_message_count", "Assistant replies", "Engagement"),
    N("decision_seconds", "decided_at − started_at (elapsed, not active)", "Decision duration", "seconds")],
  "questionnaire_items.csv": [T("instrument_version", "Instrument version", "Reproducibility"), T("item_id", "Item identifier", "Linking"), T("construct", "Construct", "Scoring"), T("text", "Item wording shown", "Transparency"),
    T("scale", "Response options", "Scoring"), B("reverse", "Reverse-scored", "Scoring"), T("notes", "Conditional display rules", "Scoring")],
  "questionnaire_responses_raw.csv": [PID, { ...SID, missing: "empty for FINAL block" }, T("block", "Questionnaire block", "Linking", "POST_TASK | FINAL"), T("instrument_version", "Instrument version", "Reproducibility"),
    T("item_id", "Item id", "Linking"), N("value", "Raw response as presented (NOT reverse-scored)", "Raw data", "scale points"), T("text_value", "Redacted free text", "Qualitative feedback"),
    N("presentation_order", "Order presented", "Order effects"), TS("answered_at", "Block submission time")],
  "construct_scores.csv": [PID, SID, COND, TASK, PERIOD,
    { v: "trust_tias12", def: "PRIMARY: mean of 12 TIAS items, items 1–5 reverse-scored", type: "number", units: "1–7", missing: "empty", source: "computed", purpose: "Primary outcome" },
    { v: "trust_positive7", def: "Mean TIAS items 6–12", type: "number", units: "1–7", missing: "empty", source: "computed", purpose: "Secondary" },
    { v: "distrust5_raw", def: "Mean TIAS items 1–5 (unreversed; higher = more distrust)", type: "number", units: "1–7", missing: "empty", source: "computed", purpose: "Secondary" },
    { v: "trust_stias3", def: "Mean of items 6, 10, 11 (S-TIAS)", type: "number", units: "1–7", missing: "empty", source: "computed", purpose: "Secondary" },
    { v: "purchase_intention3", def: "Mean pi01–pi03", type: "number", units: "1–7", missing: "empty = no product selected (structural)", source: "computed", purpose: "Secondary" },
    { v: "decision_confidence", def: "conf01", type: "number", units: "1–7", missing: "empty", source: "computed", purpose: "Exploratory" },
    B("attention_pass", "attn01 == 2 (period 2 only)", "Preregistered exclusion", "computed")],
  "behavioural_events.csv": [{ v: "event_id", def: "Event UUID", type: "uuid", source: "server", purpose: "Dedup" }, PID, { ...SID, missing: "empty" },
    T("experiment_version", "Catalogue/experiment version", "Reproducibility"), { ...COND, missing: "empty" }, { ...TASK, missing: "empty" }, { ...SEQ, missing: "empty" },
    T("event_type", "Event type (EVENT_TAXONOMY.md)", "Behaviour"), N("event_schema_version", "Event schema version", "Reproducibility"), T("origin", "CLIENT (observed in browser) or SERVER (authoritative)", "Provenance", "CLIENT | SERVER"),
    TS("server_timestamp", "Received/created at"), TS("client_timestamp", "Browser clock at event (may drift)"), N("client_sequence", "Per-page monotonic counter", "Missing-event detection"),
    T("entity_type", "Entity type", "Linking"), T("entity_id", "Entity id", "Linking"), T("payload", "Validated JSON payload", "Behaviour")],
  "product_interactions.csv": [PID, SID, COND, TASK, T("product_id", "Product", "Behaviour"), N("detail_views", "Detail opens", "Information search"), N("dwell_ms", "Total detail dwell", "Information search", "ms"),
    N("compare_adds", "Added to comparison", "Comparison"), N("basket_adds", "Added to basket", "Provisional choice"), N("recommendation_clicks", "Clicked from a recommendation card", "Engagement"),
    B("recommended", "Recommended at least once in session", "Exposure")],
  "product_selections.csv": [SID, PID, COND, TASK, PERIOD, T("product_id", "Selected product", "Choice", undefined), B("no_selection", "Chose not to select", "Choice"),
    N("price_inr", "Notional price of selection", "Simulated spending", "INR (notional)"), B("within_budget", "Price ≤ task budget", "Choice quality"),
    B("was_recommended", "Selected product was recommended in this session", "Recommendation acceptance"), B("was_top_recommendation", "Selected product was ranked first in some recommendation", "Recommendation acceptance"),
    N("selection_changes", "Basket changes before final decision", "Decision process"), N("task_fit", "Researcher-defined fit score of the selected product (never shown)", "Choice quality", "0–100", "catalogue"), TS("decided_at", "Decision time")],
  "recommendations.csv": [SID, COND, TASK, { v: "message_id", def: "Assistant message UUID", type: "uuid", source: "server", purpose: "Linking" }, T("product_id", "Recommended product", "Exposure"), N("rank", "1 = first-listed", "Exposure"), TS("created_at", "Shown at")],
  "conversation_metrics.csv": [SID, PID, COND, TASK, N("turn", "Turn number", "Conversation structure"), T("role", "participant | assistant", "Conversation structure"), N("char_count", "Length", "Verbosity", "characters"),
    N("redaction_count", "Redactions applied", "Privacy audit"), T("intent", "Rule-based intent (T only)", "Coverage"), N("latency_ms", "Request→reply wall time (T padded; see LLM_CONFIGURATION.md)", "Latency", "ms"),
    T("provider", "Provider", "Provenance"), T("model", "Model id", "Provenance"), T("prompt_version", "Prompt version", "Provenance"), N("input_tokens", "Input tokens", "Cost/quota", "tokens"), N("output_tokens", "Output tokens", "Cost/quota", "tokens"),
    N("retries", "Retries", "Reliability"), T("error_class", "Error class if failed", "Reliability"), N("grounding_dropped", "Invalid product ids removed from model output", "Grounding")],
  "technical_errors.csv": [{ ...PID, missing: "empty" }, { ...SID, missing: "empty" }, T("area", "Subsystem", "Reliability"), T("error_class", "Class", "Reliability"), T("detail", "Short message (no personal data)", "Debugging"), TS("created_at", "When")],
  "data_quality_flags.csv": [PID, T("rule", "Rule id (QUALITY_RULES)", "Data quality"), T("severity", "INFO | REVIEW | PREREGISTERED_EXCLUSION", "Data quality"), T("detail", "JSON detail", "Data quality"), TS("created_at", "Flagged at")],
  "participant_exclusion_log.csv": [PID, T("rule", "Rule", "Exclusion audit"), T("decision", "EXCLUDE | RETAIN", "Exclusion audit"), T("rationale", "Human rationale", "Exclusion audit"), TS("created_at", "Decided at")],
  "analysis_ready_long.csv": [PID, SID, SEQ, PERIOD, COND, TASK, B("excluded", "Excluded by a recorded preregistered decision", "Analysis set"),
    { v: "trust_tias12", def: "Primary outcome", type: "number", units: "1–7", missing: "empty", source: "computed", purpose: "Primary" },
    { v: "trust_stias3", def: "S-TIAS", type: "number", units: "1–7", missing: "empty", source: "computed", purpose: "Secondary" },
    { v: "distrust5_raw", def: "Distrust cluster", type: "number", units: "1–7", missing: "empty", source: "computed", purpose: "Secondary" },
    { v: "purchase_intention3", def: "PI (structurally missing without a selection)", type: "number", units: "1–7", missing: "empty", source: "computed", purpose: "Secondary" },
    { v: "decision_confidence", def: "Exploratory", type: "number", units: "1–7", missing: "empty", source: "computed", purpose: "Exploratory" },
    B("selected_any", "Made a selection (not 'none')", "Behavioural secondary"), B("chose_recommended", "Selected a recommended product", "Behavioural secondary"),
    N("price_inr", "Simulated spend", "Behavioural", "INR (notional)"), N("task_fit", "Fit of chosen product", "Choice quality", "0–100"), N("messages", "Participant messages", "Engagement"),
    N("decision_seconds", "Elapsed decision time", "Process", "seconds")],
  "analysis_ready_wide.csv": [PID, SEQ, B("excluded", "Excluded by recorded preregistered decision", "Analysis set"),
    ...["T", "G"].flatMap((c) => ["trust_tias12", "trust_stias3", "distrust5_raw", "purchase_intention3", "decision_confidence", "selected_any", "chose_recommended", "price_inr", "task_fit", "messages", "decision_seconds", "period", "task_id"]
      .map((m) => ({ v: `${m}_${c}`, def: `${m} in condition ${c}`, type: "mixed", missing: "empty", source: "computed", purpose: "Paired analysis" } as Var))),
    N("pref01", "Preferred assistant: 1 first, 2 second, 0 none", "Preference", undefined, "participant"),
    T("preferred_condition", "pref01 recoded to condition", "Preference", "T | G | none"), T("useful_condition", "useful01 recoded to condition", "Comparative usefulness", "T | G | same"),
    T("manipulation_check", "mc01 recoded: which seemed generative", "Manipulation check", "T | G | both | neither | not_sure"),
    T("age_bracket", "Age bracket", "Sample description", undefined, "participant"), T("gender", "Gender (optional)", "Sample description", undefined, "participant"), T("country", "Country", "Sample description", undefined, "participant"),
    T("genai_use_freq", "Generative AI use frequency", "Moderator (exploratory)", undefined, "participant"), T("chatbot_use_freq", "Chatbot use frequency", "Moderator (exploratory)", undefined, "participant"),
    N("ai_familiarity", "AI familiarity 1–7", "Moderator (exploratory)", undefined, "participant"), N("tech_confidence", "Technology confidence 1–7", "Moderator (exploratory)", undefined, "participant")],
};

export function dictionaryCsvRows() {
  return Object.entries(DICTIONARY).flatMap(([file, vars]) => vars.map((x) => ({
    file, variable: x.v, definition: x.def, data_type: x.type, units: x.units ?? "", allowed_values: x.allowed ?? "",
    missing_value: x.missing ?? "never missing", coding: x.coding ?? "", collection_source: x.source, scientific_purpose: x.purpose,
  })));
}
