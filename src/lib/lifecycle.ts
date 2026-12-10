/** Experiment lifecycle state machine. Every transition is authenticated, validated and logged. */
export const STATES = [
  "DEVELOPMENT", "INTERNAL_TEST", "PILOT", "APPROVAL_PENDING", "LIVE_COLLECTION",
  "COLLECTION_PAUSED", "COLLECTION_CLOSED", "DATASET_FROZEN", "ANALYSIS_UNLOCKED",
] as const;
export type LifecycleState = (typeof STATES)[number];

export const TRANSITIONS: Record<LifecycleState, LifecycleState[]> = {
  DEVELOPMENT: ["INTERNAL_TEST", "APPROVAL_PENDING"],
  INTERNAL_TEST: ["DEVELOPMENT", "APPROVAL_PENDING", "PILOT"],
  APPROVAL_PENDING: ["INTERNAL_TEST", "PILOT", "LIVE_COLLECTION"],
  PILOT: ["APPROVAL_PENDING", "INTERNAL_TEST"],
  LIVE_COLLECTION: ["COLLECTION_PAUSED", "COLLECTION_CLOSED"],
  COLLECTION_PAUSED: ["LIVE_COLLECTION", "COLLECTION_CLOSED"],
  COLLECTION_CLOSED: ["DATASET_FROZEN"],
  DATASET_FROZEN: ["ANALYSIS_UNLOCKED"],
  ANALYSIS_UNLOCKED: [],
};

export interface GateContext {
  ethicsStatus: string; // NOT_SUBMITTED | SUBMITTED | APPROVED | EXEMPT_DETERMINED | SELF_ASSESSED_NO_COMMITTEE | REJECTED
  configApproved: boolean;
  preregistrationUrl: string | null;
  qualityReviewComplete: boolean;
}

/** Returns a list of reasons the transition is blocked (empty = allowed). */
export function transitionBlockers(from: LifecycleState, to: LifecycleState, ctx: GateContext): string[] {
  const out: string[] = [];
  if (!TRANSITIONS[from].includes(to)) out.push(`Transition ${from} → ${to} is not permitted`);
  const ethicsOk = ctx.ethicsStatus === "APPROVED" || ctx.ethicsStatus === "EXEMPT_DETERMINED" || ctx.ethicsStatus === "SELF_ASSESSED_NO_COMMITTEE";
  if ((to === "PILOT" || to === "LIVE_COLLECTION") && !ethicsOk) out.push("An ethics decision (approval, exemption, or a documented self-assessment for independent research) must be recorded first");
  if ((to === "PILOT" || to === "LIVE_COLLECTION") && !ctx.configApproved) out.push("Both researchers must approve the experiment configuration first");
  if (to === "LIVE_COLLECTION" && !ctx.preregistrationUrl) out.push("A preregistration URL must be recorded before the main study opens");
  if (to === "DATASET_FROZEN" && !ctx.qualityReviewComplete) out.push("All REVIEW data-quality flags need a recorded human decision before freezing");
  return out;
}

/** Which cohort (if any) the public study link enrols in this state. */
export function publicEnrolmentCohort(state: LifecycleState, paused: boolean): "MAIN" | "PILOT" | null {
  if (paused) return null;
  if (state === "LIVE_COLLECTION") return "MAIN";
  if (state === "PILOT") return "PILOT";
  return null;
}

/** Comparative (condition-level) outcomes may be shown only after unlocking. */
export function outcomesUnblinded(state: LifecycleState): boolean {
  return state === "ANALYSIS_UNLOCKED";
}

/** Row-level outcome exports allowed once the dataset is frozen (analysis needs the files). */
export function outcomeExportAllowed(state: LifecycleState): boolean {
  return state === "DATASET_FROZEN" || state === "ANALYSIS_UNLOCKED";
}
