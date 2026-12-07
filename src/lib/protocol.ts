/** Research questions and hypotheses as displayed in the dashboard (mirrors docs/RESEARCH_QUESTIONS_AND_HYPOTHESES.md). */
export const RESEARCH_QUESTIONS = [
  "RQ1. Do consumers report different levels of trust in a live LLM shopping assistant than in a conventional rule-based shopping assistant when both are used for the same kind of shopping task?",
  "RQ2. Do consumers' simulated shopping decisions (making a selection, and choosing a product the assistant recommended) differ between the two assistants?",
  "RQ3. Is trust in an assistant associated with whether a participant chooses a product that assistant recommended, and does that association differ between the assistants? (exploratory)",
];
export const HYPOTHESES = [
  { id: "H1 (primary, confirmatory)", text: "Trust (12-item TIAS mean) differs between the LLM assistant and the rule-based assistant. Two-sided; no direction is assumed." },
  { id: "H2 (secondary)", text: "The proportion of tasks in which a participant chooses a product the assistant recommended differs between assistants (McNemar, paired)." },
  { id: "H3 (secondary)", text: "Purchase intention toward the selected product differs between assistants (among participants who selected a product in both tasks)." },
  { id: "E1–E4 (exploratory)", text: "Order and task effects; S-TIAS and distrust subscales; overall preference; association of trust with recommendation acceptance." },
];
