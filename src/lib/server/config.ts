import { eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { env } from "@/lib/env";
import { CATALOGUE_VERSION, PRODUCTS, TASKS } from "@/lib/catalogue";
import { LLM_CONFIG, systemPrompt } from "@/lib/assistants/llm";
import { TRADITIONAL_VERSION } from "@/lib/assistants/traditional";
import { INTERACTION_LIMITS } from "@/lib/assistants/types";
import { FINAL_ITEMS, FINAL_VERSION, POST_TASK_VERSION, postTaskItems, BASELINE_VERSION, SCORING_RULES } from "@/lib/questionnaire";
import { SEQUENCE_PLAN, seedHash } from "@/lib/randomisation";
import { CONSENT_VERSION } from "@/lib/consent";
import { getExperiment } from "./ops";
import { sha256 } from "./security";

/* ------------------------------------------------------------------ configuration bundle */

export function configBundle() {
  return {
    experiment: env().EXPERIMENT_ID,
    catalogueVersion: CATALOGUE_VERSION,
    catalogueSha256: sha256(JSON.stringify(PRODUCTS)),
    tasks: TASKS,
    sequences: SEQUENCE_PLAN,
    assistants: {
      T: { id: TRADITIONAL_VERSION, generative: false, responseDelayMs: env().TRADITIONAL_DELAY_MS },
      G: { id: LLM_CONFIG.id, provider: LLM_CONFIG.provider, model: LLM_CONFIG.model, promptVersion: LLM_CONFIG.promptVersion,
        settings: LLM_CONFIG.settings, promptSha256: { T1_HEADPHONES: sha256(systemPrompt("T1_HEADPHONES")), T2_SPEAKERS: sha256(systemPrompt("T2_SPEAKERS")) } },
    },
    limits: INTERACTION_LIMITS,
    instruments: { baseline: BASELINE_VERSION, postTask: POST_TASK_VERSION, final: FINAL_VERSION,
      postTaskItemsPeriod1: postTaskItems(1, true).map((i) => i.id), postTaskItemsPeriod2: postTaskItems(2, true).map((i) => i.id),
      finalItems: FINAL_ITEMS.map((i) => i.id), scoring: SCORING_RULES },
    consentVersion: CONSENT_VERSION,
    allocation: { method: "permuted blocks of 4, HMAC-SHA256 seeded Fisher–Yates", seedSha256: seedHash(env().ALLOCATION_SEED) },
  };
}

export function configId(hash: string) {
  return `cfg-${hash.slice(0, 12)}`;
}

/** Creates/activates a DRAFT config version for the current code, unless collection has started. */
export async function syncConfigVersion() {
  const exp = await getExperiment();
  const content = configBundle();
  const hash = sha256(JSON.stringify(content));
  const id = configId(hash);
  const locked = ["LIVE_COLLECTION", "COLLECTION_PAUSED", "COLLECTION_CLOSED", "DATASET_FROZEN", "ANALYSIS_UNLOCKED"].includes(exp.lifecycleState);
  if (exp.activeConfigVersionId === id) return { id, changed: false, locked };
  if (locked) return { id: exp.activeConfigVersionId, changed: false, locked, mismatch: true };
  await db().transaction(async (tx) => {
    await tx.insert(schema.configVersions).values({ id, experimentId: exp.id, status: "DRAFT", contentHash: hash, content }).onConflictDoNothing();
    if (exp.activeConfigVersionId) await tx.update(schema.configVersions).set({ status: "SUPERSEDED" }).where(eq(schema.configVersions.id, exp.activeConfigVersionId));
    await tx.update(schema.experiments).set({ activeConfigVersionId: id, allocationSeedHash: content.allocation.seedSha256, updatedAt: new Date() }).where(eq(schema.experiments.id, exp.id));
  });
  return { id, changed: true, locked };
}

