"""Reference tests for the analysis pipeline: hand-calculated values, scipy/statsmodels cross-checks and known-effect recovery."""
import math

import numpy as np
import pandas as pd
import pytest
from scipy import stats

import statistical_analysis as sa


def test_paired_t_matches_hand_calculation():
    a = np.array([4.0, 5.0, 3.0, 6.0, 5.0])
    b = np.array([5.0, 6.0, 3.5, 6.5, 6.0])
    d = b - a  # 1, 1, .5, .5, 1 -> mean .8, sd .27386
    r = sa.paired_summary(a, b, "x")
    assert r["mean_diff"] == pytest.approx(0.8)
    assert r["sd_diff"] == pytest.approx(np.std(d, ddof=1))
    assert r["t"] == pytest.approx(0.8 / (np.std(d, ddof=1) / math.sqrt(5)))
    assert r["p"] == pytest.approx(stats.ttest_rel(b, a).pvalue)
    assert r["cohen_dz"] == pytest.approx(0.8 / np.std(d, ddof=1))
    assert r["dz_ci95_low"] < r["cohen_dz"] < r["dz_ci95_high"]


def test_dz_ci_is_reasonable_for_large_n():
    # For large n the noncentral CI approaches dz ± 1.96 * sqrt(1/n + dz^2/(2n)).
    lo, hi = sa.dz_ci(0.3, 400)
    approx = 1.96 * math.sqrt(1 / 400 + 0.3**2 / 800)
    assert lo == pytest.approx(0.3 - approx, abs=0.01)
    assert hi == pytest.approx(0.3 + approx, abs=0.01)


def test_mcnemar_exact_and_counts():
    a = np.array([1, 1, 0, 0, 0, 1, 0, 0, 0, 0], bool)
    b = np.array([1, 0, 1, 1, 1, 1, 1, 0, 1, 0], bool)
    r = sa.mcnemar(a, b, "x")
    assert r["discordant_T0_G1"] == 5 and r["discordant_T1_G0"] == 1
    assert r["p_exact"] == pytest.approx(stats.binomtest(5, 6, 0.5).pvalue)
    assert r["prop_diff_G_minus_T"] == pytest.approx(0.4)


def test_holm_reference():
    assert sa.holm([0.01, 0.04, 0.03]) == pytest.approx([0.03, 0.06, 0.06])
    assert sa.holm([0.5]) == pytest.approx([0.5])


def test_alpha_matches_formula_and_omega_bounds():
    rng = np.random.default_rng(1)
    f = rng.normal(size=300)
    items = pd.DataFrame({f"i{k}": f * 0.8 + rng.normal(scale=0.6, size=300) for k in range(6)})
    x = items.to_numpy()
    k = x.shape[1]
    ref = k / (k - 1) * (1 - x.var(axis=0, ddof=1).sum() / x.sum(axis=1).var(ddof=1))
    assert sa.cronbach_alpha(items) == pytest.approx(ref)
    om = sa.mcdonald_omega(items)
    # Congeneric-equal loadings: omega ~ alpha, both high.
    assert 0.85 < om < 0.97
    assert abs(om - ref) < 0.03


def test_known_effect_is_recovered_and_null_is_not_inflated():
    res = sa.analyse(sa.synthetic(n=200, effect_dz=0.5, seed=3))
    h1 = res["H1_confirmatory_trust"]
    assert h1["n_pairs"] == 200
    assert h1["p"] < 0.001 and h1["mean_diff"] > 0
    assert h1["dz_ci95_low"] < 0.5 < h1["dz_ci95_high"] + 0.15
    # Type I error under the null stays near alpha across replications.
    rejections = sum(sa.analyse(sa.synthetic(n=60, effect_dz=0.0, seed=s))["H1_confirmatory_trust"]["p"] < 0.05 for s in range(60))
    assert rejections <= 9  # ~5% expected; binomial 99% upper bound for 60 draws is about 8-9


def test_mixed_model_agrees_with_paired_t_direction():
    res = sa.analyse(sa.synthetic(n=120, effect_dz=0.4, seed=11))
    assert res["H1_sensitivity_mixed_model"]["G"]["coef"] == pytest.approx(res["H1_confirmatory_trust"]["mean_diff"], abs=0.02)


def test_exclusions_are_respected():
    d = sa.synthetic(n=40, seed=5)
    d["analysis_ready_long"].loc[d["analysis_ready_long"].participant_id == "p000", "excluded"] = True
    res = sa.analyse(d)
    assert res["participant_flow"]["excluded_participants"] == 1
    assert res["H1_confirmatory_trust"]["n_pairs"] == 39
