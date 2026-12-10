# Measurement instruments

Implemented in `src/lib/questionnaire.ts` (versions `base-v2-short`, `post-v2-short`, `final-v2-short`). The approved version is frozen in the configuration hash at approval. Item wording below is exactly what participants see.

**Design decision (2026-12-10, before any data collection).** The researchers asked for the shortest defensible questionnaire to make recruitment of ~100 participants feasible. The session was cut from about 10–12 minutes (≈45 questions) to about 5–7 minutes (≈18 questions). Version 1 (`post-v1`: full TIAS-12, three purchase-intention items, a confidence item, a usefulness item and a longer background block) is in the git history and was never used with participants.

## 1. Trust in the assistant: PRIMARY (S-TIAS, short Trust in Automation Scale)
- **Construct.** Trust in an automated system.
- **Source.** Items come from Jian, J.-Y., Bisantz, A. M., & Drury, C. G. (2000). Foundations for an empirically determined scale of trust in automated systems. *International Journal of Cognitive Ergonomics, 4*(1), 53–71 (*DOI to verify against the publisher record*). The 3-item short form (S-TIAS: TIAS items 6, 10, 11) is from McGrath et al. (2025), *Frontiers in AI* 8:1582880, which validated the TIAS for AI systems and derived the S-TIAS.
- **Source verification.** The item stems were checked against a published reproduction of the TIAS (arXiv:2107.07374, Appendix B). The S-TIAS item selection should be re-checked against McGrath et al. (2025) before approval.
- **Adaptation.** The referent "the system" became "the shopping assistant". No other wording changes.
- **Items** (ids keep their TIAS numbers): tias06 "I am confident in the shopping assistant."; tias10 "The shopping assistant is reliable."; tias11 "I can trust the shopping assistant."
- **Scale.** 7 points, 1 = Not at all, 4 = Moderately, 7 = Extremely.
- **Scoring.** `trust_stias3` is the mean of the 3 items (all positively worded; no reverse scoring). Null if any item is missing; nothing is imputed.
- **Reliability evidence.** McGrath et al. report α = .97 for the S-TIAS. Reliability (α, ω) is recomputed per condition from our own data.
- **Trade-offs of the short form.** (1) A 3-item mean carries more measurement error than the 12-item mean, which attenuates observed effects: in the pipeline's synthetic check a true latent effect of dz = 0.40 was observed as dz ≈ 0.34. (2) The distrust items (TIAS 1–5) are no longer measured, so the trust/distrust two-factor question cannot be examined. (3) All items are positively keyed, so acquiescence cannot be separated from trust.
- **Licence.** The scale is widely reproduced in academic work. **No explicit reproduction licence was located. FLAGGED FOR RESEARCHER REVIEW.**

## 2. Purchase intention: SECONDARY (single item, adapted)
- **Construct.** The likelihood of buying the product the participant selected.
- **Source.** Adapted from the purchase-intention items of Dodds, W. B., Monroe, K. B., & Grewal, D. (1991). *Journal of Marketing Research, 28*(3), 307–319.
- **Verification status.** **WORDING NOT VERIFIED AGAINST THE ORIGINAL ARTICLE.** Researchers must check it before approval.
- **Item.** pi01: "If this were a real shopping trip, the likelihood of my buying the product I selected would be" (1 Very low – 7 Very high).
- **Shown** only when a product was selected; otherwise structurally missing.
- **Scoring.** `purchase_intention` = pi01. Single-item measures have unknown reliability; results are framed accordingly.

## 3. Attention check
An instructed-response item ("please select 2"), shown once, in period 2, between trust items 2 and 3. A failure is a preregistered exclusion candidate, applied only through a recorded human decision.

## 4. Final items (`final-v2-short`, researcher-written, not validated)
Preference for future shopping (first, second or none); a manipulation check ("which assistant seemed to write its own replies…": first, second, both, neither, not sure); and optional free text (redacted, 500 characters). Responses are recoded to condition in `analysis_ready_wide.csv`.

## 5. Baseline (`base-v2-short`)
Age bracket; gender (optional); chatbot use frequency; generative-AI tool use frequency. Used to describe the sample and for exploratory moderation (GenAI use may affect how people perceive the LLM).

## Removed in the short version
TIAS items 1–5, 7–9 and 12; purchase-intention items 2–3; decision confidence; comparative usefulness; country/region, online-shopping frequency, AI familiarity and technology confidence. Also not included: perceived usefulness (Davis, 1989), persuasion knowledge, autonomy, satisfaction.

## Session length
Eligibility (4 yes/no) + consent + 3–4 background questions + two shopping tasks (up to 6 messages each) + 3–5 questions after each task + 2–3 final questions ≈ **5–7 minutes**. Confirm with the pilot.
