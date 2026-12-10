import { beforeEach, describe, expect, it } from "vitest";
import { strFromU8, unzipSync } from "fflate";
import { eq, sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import * as L from "@/lib/server/lab";
import * as P from "@/lib/server/participant";
import { buildExport } from "@/lib/server/exports";
import { getExperiment } from "@/lib/server/ops";
import { resetDb, researchers, device, eligible, ACKS, baseline, completeJourney } from "./helpers";

const STATEMENT = "I have reviewed this configuration, the consent text and the instruments, and approve them for use.";

async function openMain() {
  const [a, b] = await researchers();
  await L.approveConfig(a, STATEMENT);
  await L.approveConfig(b, STATEMENT);
  await L.recordEthics(a, "APPROVED", "Test IRB ref 2026/001");
  await L.setPreregistration(a, "https://osf.io/abcde/");
  await L.transition(a, "LIVE_COLLECTION", "integration test");
  return [a, b] as const;
}

describe("governance, lifecycle, blinding and exports", () => {
  beforeEach(resetDb);

  it("cannot open recruitment without ethics, both approvals and preregistration", async () => {
    const [a, b] = await researchers();
    await expect(L.transition(a, "LIVE_COLLECTION", "try")).rejects.toMatchObject({ code: "TRANSITION_BLOCKED" });
    await L.approveConfig(a, STATEMENT);
    expect(await L.configApproved((await getExperiment()).activeConfigVersionId)).toBe(false); // one approval is not enough
    await L.approveConfig(b, STATEMENT);
    await expect(L.recordEthics(a, "APPROVED", "")).rejects.toMatchObject({ code: "REFERENCE_REQUIRED" });
    await expect(L.recordEthics(a, "SELF_ASSESSED_NO_COMMITTEE", "minimal")).rejects.toMatchObject({ code: "REFERENCE_REQUIRED" });
    await L.recordEthics(a, "APPROVED", "Test IRB ref 2026/001");
    await expect(L.transition(a, "LIVE_COLLECTION", "try")).rejects.toThrow(/preregistration/);
    await L.setPreregistration(a, "https://osf.io/abcde/");
    await L.transition(a, "LIVE_COLLECTION", "all gates met");
    expect((await getExperiment()).lifecycleState).toBe("LIVE_COLLECTION");
    const log = await db().select().from(schema.lifecycleTransitions);
    expect(log.at(-1)).toMatchObject({ fromState: "APPROVAL_PENDING", toState: "LIVE_COLLECTION" });
    // Configuration is locked once collection is open.
    expect((await L.syncConfigVersion()).locked).toBe(true);
    await expect(L.setTargets(a, 120, 130, 10)).rejects.toMatchObject({ code: "LOCKED" });
  });

  it("the live LLM is mandatory for MAIN participants (fixture inference is refused and logged)", async () => {
    await openMain();
    let p = (await P.startParticipant({ eligibility: eligible, device, source: "reddit", campaign: null })).participant;
    expect(p.cohort).toBe("MAIN");
    await P.recordConsent(p, { decision: "AGREED", acknowledgements: ACKS, transcriptRetention: false });
    [p] = await db().select().from(schema.participants).where(eq(schema.participants.id, p.id)) as [typeof p];
    await P.submitBaseline(p, baseline);
    [p] = await db().select().from(schema.participants).where(eq(schema.participants.id, p.id)) as [typeof p];
    const [a] = await db().select().from(schema.sequenceAssignments).where(eq(schema.sequenceAssignments.participantId, p.id));
    if (a!.firstCondition === "G") {
      const r = await P.chat(p, { message: "hello", idempotencyKey: crypto.randomUUID(), clientHistory: [] });
      expect(r.error).toBeTruthy();
      const errs = await db().select().from(schema.technicalErrors);
      expect(errs[0]?.errorClass).toBe("CONFIG");
    } else {
      const r = await P.chat(p, { message: "hello", idempotencyKey: crypto.randomUUID(), clientHistory: [] });
      expect(r.error).toBeUndefined();
    }
  });

  it("main-study capacity: stops at the target and the hard cap", async () => {
    await openMain();
    await db().execute(sql`update experiments set main_target = 1, main_hard_cap = 1`);
    await P.startParticipant({ eligibility: eligible, device, source: "direct", campaign: null });
    await db().execute(sql`update participants set status = 'COMPLETED' where cohort = 'MAIN'`);
    await expect(P.startParticipant({ eligibility: eligible, device, source: "direct", campaign: null })).rejects.toMatchObject({ code: "TARGET_REACHED" });
  });

  it("blinding: comparative behaviour hidden and outcome exports refused until freeze", async () => {
    const [a] = await researchers();
    for (let i = 0; i < 4; i++) await completeJourney("SYNTHETIC");
    expect((await L.behaviour()).blinded).toBe(true);
    // Pilot cohort export is the only FULL export allowed before freeze; MAIN FULL is refused.
    await db().execute(sql`update experiments set lifecycle_state = 'LIVE_COLLECTION'`);
    await expect(buildExport(a, "FULL", "MAIN")).rejects.toMatchObject({ code: "BLINDED" });
    const op = await buildExport(a, "OPERATIONAL", "MAIN");
    const files = Object.keys(unzipSync(op.zip)).map((f) => f.split("/").pop());
    expect(files).toContain("participants.csv");
    expect(files).not.toContain("questionnaire_responses_raw.csv");
    expect(files).not.toContain("product_selections.csv");
  });

  it("freeze requires a human decision on preregistered flags; FULL export is complete and dictionary-checked", async () => {
    const [a] = await researchers();
    const ids: string[] = [];
    for (let i = 0; i < 4; i++) ids.push(await completeJourney("SYNTHETIC", { chooseNoneInTask2: i % 2 === 0 }));
    // Move the synthetic completers into MAIN to exercise the export pipeline end to end.
    // Test-only: bypass the append-only triggers (superuser, this transaction only) to relabel the cohort.
    await db().transaction(async (tx) => {
      await tx.execute(sql`set local session_replication_role = replica`);
      await tx.execute(sql`update participants set cohort = 'MAIN' where cohort = 'SYNTHETIC'`);
      await tx.execute(sql`update sequence_assignments set cohort = 'MAIN'`);
    });
    await db().execute(sql`update experiments set lifecycle_state = 'COLLECTION_CLOSED'`);
    // Every journey completes within seconds -> Q2_TOO_FAST flags -> freeze blocked.
    await expect(L.transition(a, "DATASET_FROZEN", "collection closed at target")).rejects.toThrow(/data-quality flag/);
    const flags = await db().select().from(schema.dataQualityFlags);
    expect(flags.length).toBeGreaterThanOrEqual(4);
    await expect(L.decideExclusion(a, ids[0]!, "Q3_NO_ENGAGEMENT", "EXCLUDE", "not a preregistered exclusion rule")).rejects.toMatchObject({ code: "NOT_PREREGISTERED" });
    for (const f of flags) await L.decideExclusion(a, f.participantId, f.rule, f.participantId === ids[0] && f.severity === "PREREGISTERED_EXCLUSION" ? "EXCLUDE" : "RETAIN", "Reviewed: synthetic integration-test record");
    await L.transition(a, "DATASET_FROZEN", "all flags decided");
    const full = await buildExport(a, "FULL", "MAIN");
    const z = unzipSync(full.zip);
    const get = (name: string) => strFromU8(Object.entries(z).find(([k]) => k.endsWith("/" + name))![1]);
    const wide = get("analysis_ready_wide.csv").trim().split("\n");
    expect(wide.length).toBe(1 + 4);
    expect(wide[0]).toContain("trust_stias3_T");
    expect(wide[0]).toContain("trust_stias3_G");
    const long = get("analysis_ready_long.csv").trim().split("\n");
    expect(long.length).toBe(1 + 8);
    expect(get("analysis_ready_long.csv")).toMatch(/true/); // one excluded participant is marked
    const manifest = JSON.parse(get("export_manifest.json"));
    expect(manifest.files.length).toBeGreaterThan(15);
    for (const f of manifest.files) expect(f.sha256).toMatch(/^[0-9a-f]{64}$/);
    expect(get("product_selections.csv")).toContain("no_selection");
    expect(get("data_dictionary.csv")).toContain("trust_stias3");
  });

  it("test-data purge never touches MAIN or PILOT", async () => {
    const [a] = await researchers();
    await completeJourney("SYNTHETIC");
    await P.startParticipant({ eligibility: eligible, device, source: "direct", campaign: null, cohortOverride: "PILOT" });
    expect(await L.purgeTestData(a)).toBe(1);
    const left = await db().select().from(schema.participants);
    expect(left.map((p) => p.cohort)).toEqual(["PILOT"]);
  });

  it("preview tokens verify, expire and resist tampering", () => {
    const t = L.signPreview(Date.now() + 60_000, "abc");
    expect(L.verifyPreview(t)).toBe(true);
    expect(L.verifyPreview(t.replace(/.$/, (c) => (c === "A" ? "B" : "A")))).toBe(false);
    expect(L.verifyPreview(L.signPreview(Date.now() - 1, "abc"))).toBe(false);
    expect(L.verifyPreview("garbage")).toBe(false);
  });
});
