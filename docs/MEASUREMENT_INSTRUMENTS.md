# Measurement instruments

Implemented in `src/lib/questionnaire.ts` (versions `base-v1`, `post-v1`, `final-v1`). The approved version is frozen in the configuration hash at approval. Item wording below is exactly what participants see.

## 1. Trust in the assistant: PRIMARY (Trust in Automation Scale, TIAS)
- **Construct.** Trust in an automated system; trust and distrust treated as poles of one dimension.
- **Source.** Jian, J.-Y., Bisantz, A. M., & Drury, C. G. (2000). Foundations for an empirically determined scale of trust in automated systems. *International Journal of Cognitive Ergonomics, 4*(1), 53–71. DOI 10.1207/S15327566IJCE0401_04 (*DOI to verify against the publisher record*). Report: AFRL-HE-WP-TR-2000-0102 (DTIC ADA395339).
- **Source verification.** The 12 item stems were checked against a published reproduction (arXiv:2107.07374, Appendix B). The validation literature reviewed includes McGrath et al. (2025), *Frontiers in AI* 8:1582880, which validates the TIAS for AI and derives the S-TIAS.
- **Adaptation.** The referent "the system" became "the shopping assistant". No other wording changes.
- **Items.** tias01–05 (reverse-scored): deceptive; underhanded manner; suspicious of intent, action or outputs; wary; harmful or injurious outcome. tias06–12: confident; provides security; has integrity; dependable; reliable; can trust; familiar.
- **Scale.** 7 points, 1 = Not at all, 4 = Moderately, 7 = Extremely. McGrath et al. used 1 = Not at all to 7 = Extremely.
- **Scoring.** `trust_tias12` is the mean of the 12 items after reverse-scoring items 1–5 (8 − x). If any item is missing the score is null; nothing is imputed.
- **Reliability evidence.** Commonly reported α > .90. McGrath et al. report α = .97 for the S-TIAS. Spain et al. (2008) found a two-factor trust/distrust structure, which is why the subscales are also reported.
- **Secondary scores.** `trust_positive7` (items 6–12), `distrust5_raw` (items 1–5, unreversed) and `trust_stias3` (items 6, 10, 11).
- **Known limitations.** Item 12 ("familiar") is weakly related to trust in several validations; it is kept to preserve the published scale. Reverse-keyed items may behave as a method factor.
- **Licence.** The scale is widely reproduced in academic work. **No explicit reproduction licence was located. FLAGGED FOR RESEARCHER REVIEW**: confirm permission or fair-use status with your institution before publication.

## 2. Purchase intention: SECONDARY (adapted)
- **Construct.** The likelihood of buying the product the participant selected.
- **Source.** Adapted from the purchase-intention items of Dodds, W. B., Monroe, K. B., & Grewal, D. (1991). *Journal of Marketing Research, 28*(3), 307–319.
- **Verification status.** **WORDING NOT VERIFIED AGAINST THE ORIGINAL ARTICLE.** The adapted items follow the widely cited structure ("likelihood of purchasing", "willingness to buy", "would consider buying at the price shown"), but the original text could not be accessed in this build. Researchers must check the wording against the article before approval.
- **Items.** pi01 (likelihood, 1 Very low–7 Very high), pi02 (willingness, same anchors), pi03 (consider buying at the price shown, 1 Strongly disagree–7 Strongly agree).
- **Shown** only when a product was selected; otherwise structurally missing.
- **Scoring.** `purchase_intention3` is the mean of the three items.

## 3. Decision confidence: EXPLORATORY (single item, not validated)
"I am confident in the decision I made in this task (including a decision to select nothing)." 1–7 agreement. Labelled exploratory because it is not a validated measure.

## 4. Attention check
An instructed-response item ("please select 2"), shown once, in period 2, inside the trust block. A failure is a preregistered exclusion candidate, applied only through a recorded human decision.

## 5. Final comparative items (`final-v1`, researcher-written, not validated)
Preference for future shopping (first, second or none); comparative usefulness; a manipulation check ("which assistant seemed to write its own replies…": first, second, both, neither, not sure); and optional free text (redacted, 500 characters). Responses are recoded to condition in `analysis_ready_wide.csv`.

## 6. Baseline (`base-v1`)
Age bracket; gender (optional); country; Indian region (optional, India only); online shopping frequency; chatbot use; GenAI tool use; AI familiarity (1–7); technology confidence (1–7). The last two are single researcher-written items, not validated scales, used only to describe the sample and for exploratory moderation.

## Considered and not included (to keep the session about 10–12 minutes)
Perceived usefulness (Davis, 1989), perceived manipulation and persuasion knowledge, perceived autonomy, and satisfaction. They are candidates if the pilot shows spare time. Any addition needs a new instrument version and re-approval.
