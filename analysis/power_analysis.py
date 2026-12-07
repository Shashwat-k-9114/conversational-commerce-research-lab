#!/usr/bin/env python3
"""Power analysis for the paired (within-subjects) design. Writes power_analysis.json; numbers quoted in docs/POWER_ANALYSIS.md."""
import json
import math
from scipy import stats
from statsmodels.stats.power import TTestPower

def mde_paired(n, power, alpha=0.05):
    import numpy as np
    return float(np.ravel(TTestPower().solve_power(effect_size=None, nobs=n, alpha=alpha, power=power, alternative="two-sided"))[0])

def power_paired(n, dz, alpha=0.05):
    return float(TTestPower().power(effect_size=dz, nobs=n, alpha=alpha, alternative="two-sided"))

def mcnemar_power(n, p01, p10, alpha=0.05, sims=20000, seed=1):
    """Exact McNemar power by simulation for discordant-cell probabilities p01 (T0,G1) and p10."""
    import numpy as np
    rng = np.random.default_rng(seed)
    hits = 0
    for _ in range(sims):
        cells = rng.multinomial(n, [p01, p10, 1 - p01 - p10])
        b, c = cells[0], cells[1]
        if b + c and stats.binomtest(int(b), int(b + c), 0.5).pvalue < alpha:
            hits += 1
    return hits / sims

out = {"design": "paired t-test, two-sided, alpha .05",
       "minimum_detectable_dz": {str(n): {"power_80": round(mde_paired(n, .8), 3), "power_90": round(mde_paired(n, .9), 3)} for n in [60, 80, 90, 100, 120, 150]},
       "power_at_dz": {str(dz): {str(n): round(power_paired(n, dz), 3) for n in [80, 90, 100, 120]} for dz in [0.2, 0.25, 0.3, 0.35, 0.4, 0.5]},
       "required_n_for_dz": {str(dz): {"power_80": math.ceil(float(__import__("numpy").ravel(TTestPower().solve_power(effect_size=dz, alpha=.05, power=.8))[0])), "power_90": math.ceil(float(__import__("numpy").ravel(TTestPower().solve_power(effect_size=dz, alpha=.05, power=.9))[0]))} for dz in [0.2, 0.25, 0.3, 0.4, 0.5]},
       "raw_scale_translation": "With SD of within-person differences s_d, the detectable raw difference is dz * s_d. For s_d = 0.9 scale points (plausible for a 1-7 trust mean), dz = 0.28 corresponds to about 0.25 points.",
       "mcnemar_secondary_illustration": {f"n100_p01_{p01}_p10_{p10}": mcnemar_power(100, p01, p10, sims=5000) for p01, p10 in [(0.20, 0.08), (0.25, 0.10), (0.15, 0.10)]}}
json.dump(out, open("power_analysis.json", "w"), indent=2)
print(json.dumps(out, indent=2))
