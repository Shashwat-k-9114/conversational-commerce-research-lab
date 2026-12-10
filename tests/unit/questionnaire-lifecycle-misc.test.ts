import { describe, expect, it } from "vitest";
import { postTaskItems, scorePostTask, validateAnswers, reverseScore, FINAL_ITEMS, baselineSchema } from "@/lib/questionnaire";
import { transitionBlockers, TRANSITIONS, STATES, publicEnrolmentCohort, outcomesUnblinded, outcomeExportAllowed } from "@/lib/lifecycle";
import { csvCell, toCsv, passwordProblems } from "@/lib/server/security";
import { describeDevice, sanitiseSource, utcOffsetBucket } from "@/lib/server/device";
import { clientEventSchema, validateClientEvent, EVENT_PURPOSE, CLIENT_EVENTS, SERVER_EVENTS } from "@/lib/events";
import { DICTIONARY } from "@/lib/server/dictionary";

describe("questionnaire scoring", () => {
  it("reverse-scores items 1–5 on a 1–7 scale", () => { expect(reverseScore(1, { min: 1, max: 7, anchors: {} })).toBe(7); expect(reverseScore(4, { min: 1, max: 7, anchors: {} })).toBe(4); });
  it("computes S-TIAS-3 and single-item purchase intention against a hand-calculated reference", () => {
    const s = scorePostTask({ tias06: 6, tias10: 5, tias11: 7, pi01: 4 });
    expect(s.trust_stias3).toBeCloseTo(6, 10);
    expect(s.purchase_intention).toBe(4);
    expect(s.attention_pass).toBeNull();
    expect(scorePostTask({ tias06: 6, tias10: 5, tias11: 7, attn01: 2 }).attention_pass).toBe(true);
    expect(scorePostTask({ tias06: 6, tias10: 5, tias11: 7, attn01: 3 }).attention_pass).toBe(false);
  });
  it("returns null (no imputation) when an item is missing", () => {
    expect(scorePostTask({ tias06: 3, tias10: 4 }).trust_stias3).toBeNull();
    expect(scorePostTask({ tias06: 3, tias10: 4, tias11: 4 }).purchase_intention).toBeNull();
  });
  it("places the attention check only in period 2 and PI only after a selection", () => {
    expect(postTaskItems(1, true).some((i) => i.id === "attn01")).toBe(false);
    expect(postTaskItems(2, true).some((i) => i.id === "attn01")).toBe(true);
    expect(postTaskItems(1, false).some((i) => i.id.startsWith("pi"))).toBe(false);
    expect(postTaskItems(1, false).length).toBe(3);
    expect(postTaskItems(2, true).length).toBe(3 + 1 + 1);
    expect(postTaskItems(2, true).map((i) => i.id)).toEqual(["tias06", "tias10", "attn01", "tias11", "pi01"]);
  });
  it("validates ranges, required items and unexpected keys", () => {
    const items = postTaskItems(1, false);
    const good = Object.fromEntries(items.map((i) => [i.id, 4]));
    expect(validateAnswers(items, good).ok).toBe(true);
    expect(validateAnswers(items, { ...good, tias06: 8 }).ok).toBe(false);
    expect(validateAnswers(items, { ...good, extra: 1 }).ok).toBe(false);
    const { tias10: _omit, ...missing } = good;
    expect(validateAnswers(items, missing).ok).toBe(false);
    expect(validateAnswers(FINAL_ITEMS, { pref01: 1, mc01: 2 }).ok).toBe(true);
    expect(validateAnswers(FINAL_ITEMS, { pref01: 1, useful01: 0, mc01: 2 }).ok).toBe(false);
    expect(validateAnswers(FINAL_ITEMS, { pref01: 9, mc01: 2 }).ok).toBe(false);
  });
  it("baseline schema rejects unknown fields and accepts optional demographics", () => {
    const base = { ageBracket: "25-34", chatbotUseFreq: "monthly", genAiUseFreq: "daily" };
    expect(baselineSchema.safeParse(base).success).toBe(true);
    expect(baselineSchema.safeParse({ ...base, gender: "woman" }).success).toBe(true);
    expect(baselineSchema.safeParse({ ...base, name: "x" }).success).toBe(false);
    expect(baselineSchema.safeParse({ ...base, country: "India" }).success).toBe(false);
    expect(baselineSchema.safeParse({ ageBracket: "25-34", genAiUseFreq: "daily" }).success).toBe(false);
  });
});

describe("lifecycle gates", () => {
  const ok = { ethicsStatus: "APPROVED", configApproved: true, preregistrationUrl: "https://osf.io/abc", qualityReviewComplete: true };
  it("every transition target is a valid state", () => { for (const s of STATES) for (const t of TRANSITIONS[s]) expect(STATES).toContain(t); });
  it("blocks recruitment without ethics, approvals or preregistration", () => {
    expect(transitionBlockers("APPROVAL_PENDING", "LIVE_COLLECTION", ok)).toEqual([]);
    expect(transitionBlockers("APPROVAL_PENDING", "LIVE_COLLECTION", { ...ok, ethicsStatus: "SUBMITTED" }).length).toBe(1);
    expect(transitionBlockers("APPROVAL_PENDING", "PILOT", { ...ok, configApproved: false }).length).toBe(1);
    expect(transitionBlockers("APPROVAL_PENDING", "LIVE_COLLECTION", { ...ok, preregistrationUrl: null }).length).toBe(1);
    expect(transitionBlockers("APPROVAL_PENDING", "PILOT", { ...ok, ethicsStatus: "SELF_ASSESSED_NO_COMMITTEE" })).toEqual([]);
    expect(transitionBlockers("APPROVAL_PENDING", "PILOT", { ...ok, ethicsStatus: "NOT_SUBMITTED" }).length).toBe(1);
  });
  it("forbids skipping or reversing collection states", () => {
    expect(transitionBlockers("APPROVAL_PENDING", "ANALYSIS_UNLOCKED", ok).length).toBeGreaterThan(0);
    expect(transitionBlockers("DATASET_FROZEN", "LIVE_COLLECTION", ok).length).toBeGreaterThan(0);
    expect(transitionBlockers("COLLECTION_CLOSED", "DATASET_FROZEN", { ...ok, qualityReviewComplete: false }).length).toBe(1);
  });
  it("enrolment and blinding follow the state", () => {
    expect(publicEnrolmentCohort("APPROVAL_PENDING", false)).toBeNull();
    expect(publicEnrolmentCohort("LIVE_COLLECTION", false)).toBe("MAIN");
    expect(publicEnrolmentCohort("LIVE_COLLECTION", true)).toBeNull();
    expect(publicEnrolmentCohort("PILOT", false)).toBe("PILOT");
    expect(outcomesUnblinded("DATASET_FROZEN")).toBe(false);
    expect(outcomesUnblinded("ANALYSIS_UNLOCKED")).toBe(true);
    expect(outcomeExportAllowed("LIVE_COLLECTION")).toBe(false);
    expect(outcomeExportAllowed("DATASET_FROZEN")).toBe(true);
  });
});

describe("export safety", () => {
  it("neutralises spreadsheet formula injection", () => {
    expect(csvCell("=HYPERLINK(\"x\")")).toBe("\"'=HYPERLINK(\"\"x\"\")\"");
    expect(csvCell("+cmd")).toBe("'+cmd");
    expect(csvCell("@SUM(A1)")).toBe("'@SUM(A1)");
    expect(csvCell("-12.5")).toBe("-12.5");
    expect(csvCell("a,b")).toBe("\"a,b\"");
    expect(toCsv([{ a: 1, b: null }])).toBe("a,b\n1,\n");
  });
  it("every exported file has a documented dictionary with complete fields", () => {
    for (const [file, vars] of Object.entries(DICTIONARY)) {
      expect(vars.length, file).toBeGreaterThan(0);
      for (const v of vars) { expect(v.def.length, `${file}:${v.v}`).toBeGreaterThan(2); expect(v.purpose.length).toBeGreaterThan(2); }
      expect(new Set(vars.map((v) => v.v)).size, `${file} duplicate variables`).toBe(vars.length);
    }
  });
});

describe("events, device and auth helpers", () => {
  it("every event type has a documented purpose", () => {
    for (const k of [...Object.keys(CLIENT_EVENTS), ...SERVER_EVENTS]) expect(EVENT_PURPOSE[k as keyof typeof EVENT_PURPOSE]).toBeTruthy();
  });
  it("rejects unknown types, extra fields and malformed product ids", () => {
    const base = { idempotencyKey: crypto.randomUUID(), clientTimestamp: Date.now(), seq: 1 };
    expect(clientEventSchema.safeParse({ ...base, type: "keystroke", payload: {} }).success).toBe(false);
    const e = clientEventSchema.parse({ ...base, type: "product_detail_open", payload: { productId: "H04", from: "list", extra: 1 } });
    expect(validateClientEvent(e).ok).toBe(false);
    const e2 = clientEventSchema.parse({ ...base, type: "product_detail_open", payload: { productId: "<script>", from: "list" } });
    expect(validateClientEvent(e2).ok).toBe(false);
    const e3 = clientEventSchema.parse({ ...base, type: "search", payload: { queryLength: 6, results: 3 } });
    expect(validateClientEvent(e3).ok).toBe(true);
  });
  it("coarsens device information", () => {
    expect(describeDevice("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit Safari", 390)).toEqual({ osFamily: "iOS", browserFamily: "Safari", deviceCategory: "mobile", viewportCategory: "xs(<400)" });
    expect(describeDevice("Mozilla/5.0 (Windows NT 10.0) Chrome/140 Safari", 1440).deviceCategory).toBe("desktop");
    expect(utcOffsetBucket(-330)).toBe("UTC+6");
    expect(sanitiseSource("Reddit<script>", ["reddit"])).toBe("direct");
    expect(sanitiseSource("REDDIT", ["reddit"])).toBe("reddit");
  });
  it("enforces the password policy", () => {
    expect(passwordProblems("short", "a@b.c").length).toBeGreaterThan(0);
    expect(passwordProblems("password12345!A", "a@b.c").length).toBeGreaterThan(0);
    expect(passwordProblems("Tr0ub4dor&Horse!", "viddushi@x.org")).toEqual([]);
    expect(passwordProblems("correct horse battery staple long", "x@y.z")).toEqual([]);
  });
});
