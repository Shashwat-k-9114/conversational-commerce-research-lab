# Statistical analysis plan (DRAFT v2, short instrument; to be frozen in the preregistration)

Implemented in `analysis/statistical_analysis.py`. Validated against hand-calculated references and known-effect simulations (`analysis/test_statistical_analysis.py`, 8 tests).

## 1. Design
Within-subjects, two conditions: T (rule-based) and G (live LLM). Two parallel tasks (T1 headphones, T2 speakers). Four counterbalanced sequences (A–D) cross condition order with task, allocated by permuted blocks of 4 (RANDOMISATION_METHOD.md). Each participant gives two sessions, and every analysis respects that pairing.

## 2. Sample, stopping and overshoot
- Target: 100 valid paired completions. Hard cap: 110 (completed plus active).
- Recruitment closes when valid completions reach 100. Active participants may finish. Their data are analysed if valid, which is the preregistered overshoot.
- The stopping decision never uses outcome data, and the dashboard cannot show comparative outcomes before `ANALYSIS_UNLOCKED`.
- If recruitment stalls, the end date is set in the preregistration (proposal: 12 weeks after opening). Analysis then proceeds with the sample obtained, and power is reported.
- Pilot participants (target 12) are analysed separately, only for feasibility, and never pooled.

## 3. Analysis sets
- **Primary set.** Completers without a recorded preregistered exclusion who have a complete S-TIAS (3 items) in both sessions.
- **Preregistered exclusions,** applied only by a recorded human decision in the dashboard:
  - Q1: failed the instructed-response item.
  - Q2: under 2.5 minutes (150 s) from consent to completion (the expected duration is 5–7 minutes).
- **Review-only flags** (never sufficient to exclude): Q3 no messages sent in a task; Q4 the same answer to all six trust items across both tasks (a legitimate pattern too, so review only); Q5 two or more assistant errors in one session. Sensitivity analysis S-B excludes Q5 participants.

## 4. Confirmatory test (H1)
- Paired t-test of `trust_stias3` (G − T). Report the mean difference with 95% CI, t, df, p, and Cohen's dz with a 95% CI from the noncentral t.
- Sensitivity checks:
  - (a) Wilcoxon signed-rank with rank-biserial r.
  - (b) Linear mixed model `trust ~ condition + period + task + (1 | participant)`.
  - (c) Grizzle carry-over check (low power; diagnostic only).
- Inference rests on the paired t-test; disagreements are reported, not resolved by choice.

## 5. Secondary tests (one family, Holm)
- H2: chose a recommended product. Exact McNemar; paired difference in proportions with Wald CI.
- H3: purchase intention (single item) among participants with selections in both tasks. Paired t-test.
- S1: made any selection. Exact McNemar.

## 6. Exploratory analyses (labelled, uncorrected)
- Preference counts: binomial test of G vs T among participants with a preference.
- Manipulation-check distribution.
- GEE logistic model `chose_recommended ~ trust_c × condition`, clustered by participant. This is an association, not causation.
- Optional moderation by GenAI-use frequency. Underpowered; descriptive only.

## 7. Missing data
Construct scores need all items, which the UI enforces for required items. Purchase intention is structurally missing when nothing was selected; this is not imputed and is reported. There is no imputation anywhere.

## 8. Reliability
Cronbach's α and McDonald's ω total (one-factor principal-axis model) for the 3 S-TIAS items, per condition.

## 9. Deviations
Any change after preregistration is logged in the dashboard's protocol-deviation register and reported.

## 10. Reporting rules
- Selections are "simulated choices", never "purchases".
- Null results are reported with CIs and the minimum detectable effect.
- Generalisation is limited to these implemented assistants.
- Trust–choice associations are not described causally.
