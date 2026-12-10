# Power analysis

Computed by `analysis/power_analysis.py` (statsmodels `TTestPower`; McNemar by exact simulation). Output: `analysis/power_analysis.json`.

## Primary outcome (paired t-test, two-sided, α = .05)
| Valid pairs | Minimum detectable dz (80% power) | dz (90% power) |
|---|---|---|
| 60 | 0.368 | 0.425 |
| 80 | 0.317 | 0.367 |
| 90 | 0.299 | 0.345 |
| **100** | **0.283** | **0.327** |
| 120 | 0.258 | 0.298 |

Power at selected true effects:

| dz | n = 80 | n = 90 | n = 100 | n = 120 |
|---|---|---|---|---|
| 0.20 | .42 | .47 | .51 | .58 |
| 0.30 | .76 | .80 | .84 | .90 |
| 0.40 | .94 | .96 | .98 | .99 |

**Short-form attenuation.** The primary outcome is now the 3-item S-TIAS. Power is computed on the observed dz, but measurement error in a 3-item mean shrinks the observed effect relative to the latent one (synthetic check: latent dz 0.40 → observed ≈ 0.34, about a 15% reduction). Roughly, 100 pairs now detect a latent effect of about dz 0.33 with 80% power, versus about 0.28 with the 12-item scale. This is the accepted cost of a 5–7 minute study.

**Interpretation.** With about 100 valid pairs, the study detects within-person differences of dz ≈ 0.28 or larger with 80% power. dz is the mean difference divided by the SD of the differences. For an SD of differences around 0.9 scale points on the 1–7 trust mean, that is roughly 0.25 points. Smaller true differences (dz ≈ 0.2) would be missed about half the time. A non-significant H1 is therefore **not** evidence of equivalence; the confidence interval is reported instead. Equivalence would need a preregistered SESOI and roughly 200+ pairs.

## Secondary binary outcomes (McNemar, n = 100, simulated power)
| Discordant probabilities p(T0,G1) / p(T1,G0) | Power |
|---|---|
| .20 / .08 | 0.54 |
| .25 / .10 | 0.66 |
| .15 / .10 | 0.12 |

The behavioural secondaries are **underpowered** unless effects are large. They are reported with effect sizes and CIs, and framed as secondary.

## Sample-size decision
Target **100 valid paired completions**, with a hard cap of 110 (completed plus active) for overshoot. A ~15% pre-exclusion loss is expected (attention check, preregistered speed rule), so roughly 115–120 starters are needed. The stopping rule is fixed in advance (STATISTICAL_ANALYSIS_PLAN.md §2) and never depends on interim results; the dashboard hides comparative outcomes during collection.
