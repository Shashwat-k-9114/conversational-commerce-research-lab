#!/usr/bin/env python3
"""
Conversational Commerce Research Lab — reproducible analysis pipeline.

Usage:
    python statistical_analysis.py --data <export folder> --out <results folder>
    python statistical_analysis.py --selftest            # synthetic data with known effects

Implements STATISTICAL_ANALYSIS_PLAN.md. Sections are labelled CONFIRMATORY (H1), SECONDARY
(H2, H3; Holm-corrected as one family) and EXPLORATORY. Sessions are nested in participants; every
inferential test is paired or uses participant-clustered models. Selections are SIMULATED choices,
not purchases.
"""
from __future__ import annotations

import argparse
import json
import math
import sys
from pathlib import Path

import numpy as np
import pandas as pd
from scipy import stats

ALPHA = 0.05
TIAS_ITEMS = [f"tias{i:02d}" for i in range(1, 13)]
TIAS_REVERSED = TIAS_ITEMS[:5]


# ----------------------------------------------------------------------------- reliability
def cronbach_alpha(items: pd.DataFrame) -> float:
    x = items.dropna().to_numpy(dtype=float)
    k = x.shape[1]
    if x.shape[0] < 3 or k < 2:
        return float("nan")
    item_var = x.var(axis=0, ddof=1).sum()
    total_var = x.sum(axis=1).var(ddof=1)
    return float(k / (k - 1) * (1 - item_var / total_var)) if total_var > 0 else float("nan")


def mcdonald_omega(items: pd.DataFrame, iters: int = 200) -> float:
    """Omega total from a one-factor model fitted by iterative principal-axis factoring on the correlation matrix."""
    x = items.dropna().to_numpy(dtype=float)
    if x.shape[0] < 5:
        return float("nan")
    r = np.corrcoef(x, rowvar=False)
    if not np.all(np.isfinite(r)):
        return float("nan")
    h2 = 1 - 1 / np.diag(np.linalg.pinv(r))  # SMC starting communalities
    for _ in range(iters):
        rr = r.copy()
        np.fill_diagonal(rr, h2)
        vals, vecs = np.linalg.eigh(rr)
        lam = vecs[:, -1] * math.sqrt(max(vals[-1], 1e-12))
        new_h2 = np.clip(lam**2, 1e-6, 0.999)
        if np.max(np.abs(new_h2 - h2)) < 1e-8:
            break
        h2 = new_h2
    lam = np.abs(lam) if lam.sum() < 0 else lam
    psi = 1 - lam**2
    return float(lam.sum() ** 2 / (lam.sum() ** 2 + psi.sum()))


# ----------------------------------------------------------------------------- paired tests
def paired_summary(a: np.ndarray, b: np.ndarray, label: str) -> dict:
    """b - a (e.g. G - T). Returns t-test, CI, Cohen's dz with noncentral-t CI, and Wilcoxon sensitivity."""
    d = np.asarray(b, float) - np.asarray(a, float)
    n = d.size
    out: dict = {"comparison": label, "n_pairs": int(n)}
    if n < 3:
        return out | {"note": "fewer than 3 complete pairs"}
    md, sd = d.mean(), d.std(ddof=1)
    se = sd / math.sqrt(n)
    tcrit = stats.t.ppf(1 - ALPHA / 2, n - 1)
    t, p = stats.ttest_rel(b, a)
    dz = md / sd if sd > 0 else float("nan")
    lo, hi = dz_ci(dz, n)
    w = stats.wilcoxon(d, zero_method="wilcox", alternative="two-sided") if np.any(d != 0) else None
    rbc = rank_biserial(d)
    return out | {
        "mean_a": float(np.mean(a)), "mean_b": float(np.mean(b)), "mean_diff": float(md), "sd_diff": float(sd),
        "ci95_low": float(md - tcrit * se), "ci95_high": float(md + tcrit * se), "t": float(t), "df": int(n - 1), "p": float(p),
        "cohen_dz": float(dz), "dz_ci95_low": lo, "dz_ci95_high": hi,
        "wilcoxon_W": float(w.statistic) if w else float("nan"), "wilcoxon_p": float(w.pvalue) if w else 1.0, "rank_biserial": rbc,
    }


def dz_ci(dz: float, n: int) -> tuple[float, float]:
    """95% CI for dz by inverting the noncentral t distribution."""
    if not np.isfinite(dz):
        return float("nan"), float("nan")
    t_obs = dz * math.sqrt(n)
    df = n - 1

    def solve(target: float) -> float:
        lo, hi = t_obs - 15, t_obs + 15
        for _ in range(200):
            mid = (lo + hi) / 2
            if stats.nct.cdf(t_obs, df, mid) > target:
                lo = mid
            else:
                hi = mid
        return mid / math.sqrt(n)

    return float(solve(0.975)), float(solve(0.025))


def rank_biserial(d: np.ndarray) -> float:
    d = d[d != 0]
    if d.size == 0:
        return 0.0
    ranks = stats.rankdata(np.abs(d))
    pos, neg = ranks[d > 0].sum(), ranks[d < 0].sum()
    return float((pos - neg) / (pos + neg))


def mcnemar(a: np.ndarray, b: np.ndarray, label: str) -> dict:
    """Exact McNemar test on paired binary outcomes (a = T, b = G)."""
    a, b = np.asarray(a, bool), np.asarray(b, bool)
    n01 = int(np.sum(~a & b))  # 0 under T, 1 under G
    n10 = int(np.sum(a & ~b))
    n = n01 + n10
    p = float(stats.binomtest(n01, n, 0.5).pvalue) if n > 0 else 1.0
    # Paired proportion difference with Wald CI (Newcombe would be preferable for small n; reported as descriptive).
    N = a.size
    diff = (b.mean() - a.mean()) if N else float("nan")
    se = math.sqrt(max((n01 + n10) / N**2 - (n01 - n10) ** 2 / N**3, 0)) if N else float("nan")
    return {"comparison": label, "n_pairs": N, "prop_T": float(a.mean()) if N else float("nan"), "prop_G": float(b.mean()) if N else float("nan"),
            "discordant_T0_G1": n01, "discordant_T1_G0": n10, "prop_diff_G_minus_T": float(diff),
            "diff_ci95_low": float(diff - 1.96 * se), "diff_ci95_high": float(diff + 1.96 * se), "p_exact": p,
            "odds_ratio_discordant": (n01 / n10) if n10 else float("inf") if n01 else float("nan")}


def holm(pvals: list[float]) -> list[float]:
    order = np.argsort(pvals)
    m = len(pvals)
    adj = np.empty(m)
    running = 0.0
    for rank, idx in enumerate(order):
        running = max(running, (m - rank) * pvals[idx])
        adj[idx] = min(running, 1.0)
    return adj.tolist()


# ----------------------------------------------------------------------------- data loading
def load(folder: Path) -> dict[str, pd.DataFrame]:
    def read(name: str) -> pd.DataFrame | None:
        p = folder / name
        return pd.read_csv(p) if p.exists() else None
    out = {k: read(f"{k}.csv") for k in ["analysis_ready_long", "analysis_ready_wide", "questionnaire_responses_raw", "participants", "sequence_assignments"]}
    if out["analysis_ready_long"] is None:
        sys.exit(f"analysis_ready_long.csv not found in {folder}")
    return out  # type: ignore[return-value]


def to_bool(s: pd.Series) -> pd.Series:
    return s.map({True: True, False: False, "true": True, "false": False, "True": True, "False": False}).astype("boolean")


# ----------------------------------------------------------------------------- analysis
def analyse(data: dict[str, pd.DataFrame]) -> dict:
    long = data["analysis_ready_long"].copy()
    long["excluded"] = to_bool(long["excluded"]).fillna(False)
    for c in ["selected_any", "chose_recommended"]:
        long[c] = to_bool(long[c])
    res: dict = {"notes": [
        "Selections are simulated choices in a fictional store; they are not purchases.",
        "Each participant contributes two sessions; all tests are paired or participant-clustered.",
        "Associations between trust and choices are not causal estimates.",
    ]}
    flow = {"sessions_in_file": int(len(long)), "participants_in_file": int(long.participant_id.nunique()),
            "excluded_participants": int(long.loc[long.excluded, "participant_id"].nunique())}
    a = long[~long.excluded]
    flow["analysed_participants"] = int(a.participant_id.nunique())
    res["participant_flow"] = flow

    wide = a.pivot_table(index="participant_id", columns="condition", values=["trust_tias12", "trust_stias3", "distrust5_raw", "purchase_intention3", "decision_confidence"], aggfunc="first")
    def pair(var: str) -> tuple[np.ndarray, np.ndarray]:
        if (var, "T") not in wide or (var, "G") not in wide:
            return np.array([]), np.array([])
        sub = wide[[(var, "T"), (var, "G")]].dropna()
        return sub[(var, "T")].to_numpy(float), sub[(var, "G")].to_numpy(float)

    # Descriptives
    desc = a.groupby("condition")[["trust_tias12", "trust_stias3", "distrust5_raw", "purchase_intention3", "decision_confidence", "price_inr", "messages", "decision_seconds"]].agg(["count", "mean", "std"])
    res["descriptives"] = {f"{c[0]}|{c[1]}|{cond}": (None if pd.isna(v) else float(v)) for cond, row in desc.iterrows() for c, v in row.items()}

    # CONFIRMATORY H1
    t_, g_ = pair("trust_tias12")
    res["H1_confirmatory_trust"] = paired_summary(t_, g_, "TIAS-12 trust: G (LLM) − T (rule-based)")

    # Mixed model with period and task (sensitivity for H1)
    try:
        import statsmodels.formula.api as smf
        mm = a.dropna(subset=["trust_tias12"]).copy()
        mm["G"] = (mm.condition == "G").astype(int)
        mm["period2"] = (mm.period == 2).astype(int)
        mm["speakers"] = (mm.task_id == "T2_SPEAKERS").astype(int)
        fit = smf.mixedlm("trust_tias12 ~ G + period2 + speakers", mm, groups=mm["participant_id"]).fit(reml=True)
        res["H1_sensitivity_mixed_model"] = {k: {"coef": float(fit.params[k]), "se": float(fit.bse[k]), "p": float(fit.pvalues[k]),
            "ci95_low": float(fit.conf_int().loc[k, 0]), "ci95_high": float(fit.conf_int().loc[k, 1])} for k in ["G", "period2", "speakers"]}
        res["H1_sensitivity_mixed_model"]["n_obs"] = int(fit.nobs)
    except Exception as e:  # pragma: no cover
        res["H1_sensitivity_mixed_model"] = {"error": str(e)}

    # Carry-over (Grizzle): participant totals compared between T-first and G-first groups.
    seq = a.groupby("participant_id").agg(first=("condition", lambda s: s[a.loc[s.index, "period"] == 1].iloc[0] if (a.loc[s.index, "period"] == 1).any() else None),
                                          total=("trust_tias12", lambda s: s.sum(min_count=2)))
    seq = seq.dropna()
    if seq["first"].nunique() == 2:
        tt = stats.ttest_ind(seq.loc[seq["first"] == "T", "total"], seq.loc[seq["first"] == "G", "total"], equal_var=False)
        res["H1_carryover_check"] = {"t": float(tt.statistic), "p": float(tt.pvalue), "note": "Exploratory diagnostic; low power by design."}

    # SECONDARY (one family, Holm)
    sec = {}
    bw = a.pivot_table(index="participant_id", columns="condition", values="chose_recommended", aggfunc="first").dropna()
    sec["H2_chose_recommended"] = mcnemar(bw["T"].astype(bool).to_numpy(), bw["G"].astype(bool).to_numpy(), "Chose a recommended product: G vs T") if {"T", "G"} <= set(bw.columns) else {"note": "insufficient data"}
    pt, pg = pair("purchase_intention3")
    sec["H3_purchase_intention"] = paired_summary(pt, pg, "Purchase intention (both tasks with a selection): G − T")
    sa = a.pivot_table(index="participant_id", columns="condition", values="selected_any", aggfunc="first").dropna()
    sec["S_selected_any"] = mcnemar(sa["T"].astype(bool).to_numpy(), sa["G"].astype(bool).to_numpy(), "Made any selection: G vs T") if {"T", "G"} <= set(sa.columns) else {"note": "insufficient data"}
    keys = [k for k in sec if "p" in sec[k] or "p_exact" in sec[k]]
    adj = holm([sec[k].get("p", sec[k].get("p_exact", 1.0)) for k in keys])
    for k, v in zip(keys, adj):
        sec[k]["p_holm"] = v
    res["secondary"] = sec

    # EXPLORATORY
    exp: dict = {}
    for var in ["trust_stias3", "distrust5_raw", "decision_confidence"]:
        x, y = pair(var)
        exp[var] = paired_summary(x, y, f"{var}: G − T")
    wide_p = data.get("analysis_ready_wide")
    if wide_p is not None and "preferred_condition" in wide_p:
        wp = wide_p[~to_bool(wide_p["excluded"]).fillna(False)]
        pref = wp["preferred_condition"].value_counts().to_dict()
        g_n, t_n = int(pref.get("G", 0)), int(pref.get("T", 0))
        exp["preference"] = {"counts": {str(k): int(v) for k, v in pref.items()},
                             "binomial_p_G_vs_T": float(stats.binomtest(g_n, g_n + t_n, 0.5).pvalue) if g_n + t_n else None}
        if "manipulation_check" in wp:
            exp["manipulation_check"] = {str(k): int(v) for k, v in wp["manipulation_check"].value_counts().to_dict().items()}
    try:
        import statsmodels.api as sm
        import statsmodels.formula.api as smf
        g = a.dropna(subset=["trust_tias12", "chose_recommended"]).copy()
        g["y"] = g.chose_recommended.astype(int)
        g["trust_c"] = g.trust_tias12 - g.trust_tias12.mean()
        g["G"] = (g.condition == "G").astype(int)
        if g.y.nunique() == 2 and g.participant_id.nunique() >= 10:
            gee = smf.gee("y ~ trust_c * G", "participant_id", g, family=sm.families.Binomial(), cov_struct=sm.cov_struct.Exchangeable()).fit()
            exp["trust_x_recommendation_acceptance_GEE"] = {k: {"coef_logodds": float(gee.params[k]), "p": float(gee.pvalues[k])} for k in gee.params.index}
            exp["trust_x_recommendation_acceptance_GEE"]["note"] = "Association only; not causal."
    except Exception as e:  # pragma: no cover
        exp["trust_x_recommendation_acceptance_GEE"] = {"error": str(e)}
    res["exploratory"] = exp

    # Reliability from raw items
    raw = data.get("questionnaire_responses_raw")
    if raw is not None and len(raw):
        r = raw[raw.item_id.isin(TIAS_ITEMS)].merge(a[["session_id", "condition"]], on="session_id", how="inner")
        r.loc[r.item_id.isin(TIAS_REVERSED), "value"] = 8 - r.loc[r.item_id.isin(TIAS_REVERSED), "value"]
        rel = {}
        for cond, grp in r.groupby("condition"):
            m = grp.pivot_table(index="session_id", columns="item_id", values="value")
            m = m[[c for c in TIAS_ITEMS if c in m]]
            rel[str(cond)] = {"alpha": cronbach_alpha(m), "omega_total": mcdonald_omega(m), "n": int(m.dropna().shape[0])}
        res["reliability_TIAS12"] = rel
    return res


# ----------------------------------------------------------------------------- outputs
def write_outputs(res: dict, data: dict[str, pd.DataFrame], out: Path) -> None:
    out.mkdir(parents=True, exist_ok=True)
    (out / "results.json").write_text(json.dumps(res, indent=2, default=float))
    figs = out / "publication_figures"
    figs.mkdir(exist_ok=True)
    long = data["analysis_ready_long"]
    try:
        import matplotlib
        matplotlib.use("Agg")
        import matplotlib.pyplot as plt
        a = long[~to_bool(long["excluded"]).fillna(False)]
        w = a.pivot_table(index="participant_id", columns="condition", values="trust_tias12").dropna()
        if {"T", "G"} <= set(w.columns):
            fig, ax = plt.subplots(figsize=(4.2, 4.6))
            for _, row in w.iterrows():
                ax.plot([0, 1], [row["T"], row["G"]], color="#b8b2a6", lw=0.6, alpha=0.6)
            ax.errorbar([0, 1], [w["T"].mean(), w["G"].mean()], yerr=[1.96 * w["T"].sem(), 1.96 * w["G"].sem()], color="#1d5547", lw=2, marker="o", capsize=4)
            ax.set_xticks([0, 1], ["Rule-based (T)", "Live LLM (G)"])
            ax.set_ylabel("Trust (TIAS-12, 1–7)")
            ax.set_ylim(1, 7)
            ax.spines[["top", "right"]].set_visible(False)
            fig.tight_layout()
            fig.savefig(figs / "fig1_trust_paired.png", dpi=300)
            fig.savefig(figs / "fig1_trust_paired.pdf")
            plt.close(fig)
        props = a.groupby("condition")[["chose_recommended", "selected_any"]].agg(lambda s: to_bool(s).mean())
        if len(props):
            fig, ax = plt.subplots(figsize=(5, 3.4))
            x = np.arange(len(props.columns))
            for i, cond in enumerate(["T", "G"]):
                if cond in props.index:
                    ax.bar(x + (i - 0.5) * 0.36, props.loc[cond].to_numpy(dtype=float), 0.34, label={"T": "Rule-based", "G": "Live LLM"}[cond], color=["#cfc8ba", "#1d5547"][i])
            ax.set_xticks(x, ["Chose a recommended\nproduct", "Made any\nselection"])
            ax.set_ylim(0, 1)
            ax.set_ylabel("Proportion of tasks")
            ax.legend(frameon=False)
            ax.spines[["top", "right"]].set_visible(False)
            fig.tight_layout()
            fig.savefig(figs / "fig2_choices.png", dpi=300)
            fig.savefig(figs / "fig2_choices.pdf")
            plt.close(fig)
    except Exception as e:  # pragma: no cover
        print("figure generation skipped:", e)
    with pd.ExcelWriter(out / "results_tables.xlsx") as xw:
        pd.DataFrame([res["participant_flow"]]).to_excel(xw, "participant_flow", index=False)
        pd.DataFrame([res["H1_confirmatory_trust"]]).to_excel(xw, "H1_confirmatory", index=False)
        mm = res.get("H1_sensitivity_mixed_model", {})
        pd.DataFrame([{"term": k, **v} for k, v in mm.items() if isinstance(v, dict)]).to_excel(xw, "H1_mixed_model", index=False)
        pd.DataFrame([{"test": k, **v} for k, v in res["secondary"].items()]).to_excel(xw, "secondary_holm", index=False)
        pd.DataFrame([{"test": k, **v} for k, v in res["exploratory"].items() if isinstance(v, dict) and "comparison" in v]).to_excel(xw, "exploratory", index=False)
        pd.DataFrame([{"condition": k, **v} for k, v in res.get("reliability_TIAS12", {}).items()]).to_excel(xw, "reliability", index=False)
    (out / "analysis_report.md").write_text(report(res))


def fmt(x: float | None, d: int = 2) -> str:
    return "—" if x is None or (isinstance(x, float) and not math.isfinite(x)) else f"{x:.{d}f}"


def report(res: dict) -> str:
    h1 = res["H1_confirmatory_trust"]
    lines = ["# Analysis report", "", "Generated by statistical_analysis.py. Selections are simulated, not purchases.", "",
             "## Participant flow", "", *(f"- {k}: {v}" for k, v in res["participant_flow"].items()), "",
             "## CONFIRMATORY — H1 (trust, TIAS-12)", ""]
    if "p" in h1:
        lines += [f"Mean T = {fmt(h1['mean_a'])}, mean G = {fmt(h1['mean_b'])}; difference (G − T) = {fmt(h1['mean_diff'])} "
                  f"[95% CI {fmt(h1['ci95_low'])}, {fmt(h1['ci95_high'])}], t({h1['df']}) = {fmt(h1['t'])}, p = {fmt(h1['p'], 4)}, "
                  f"dz = {fmt(h1['cohen_dz'])} [{fmt(h1['dz_ci95_low'])}, {fmt(h1['dz_ci95_high'])}], n = {h1['n_pairs']} pairs.",
                  f"Sensitivity: Wilcoxon p = {fmt(h1['wilcoxon_p'], 4)}, rank-biserial r = {fmt(h1['rank_biserial'])}.",
                  "A non-significant result means the data are compatible with no difference AND with differences inside the CI; it is not evidence of equivalence."]
    else:
        lines += [f"Not estimable: {h1.get('note')}"]
    lines += ["", "## SECONDARY (Holm-corrected family)", ""]
    for k, v in res["secondary"].items():
        lines.append(f"- {k}: " + ", ".join(f"{a}={fmt(b, 4) if isinstance(b, float) else b}" for a, b in v.items() if a != "comparison"))
    lines += ["", "## EXPLORATORY (not corrected; hypothesis-generating)", ""]
    for k, v in res["exploratory"].items():
        lines.append(f"- {k}: {json.dumps(v, default=float)[:600]}")
    lines += ["", "## Reliability", "", *(f"- {k}: alpha {fmt(v['alpha'])}, omega {fmt(v['omega_total'])}, n {v['n']}" for k, v in res.get("reliability_TIAS12", {}).items()), ""]
    return "\n".join(lines)


# ----------------------------------------------------------------------------- self-test
def synthetic(n: int = 100, effect_dz: float = 0.4, seed: int = 7) -> dict[str, pd.DataFrame]:
    """Synthetic dataset with a known trust effect (G − T, in SD-of-difference units) for pipeline validation."""
    rng = np.random.default_rng(seed)
    rows, raw, wide = [], [], []
    seqs = np.array(list("ABCD") * (n // 4 + 1))[:n]
    rng.shuffle(seqs)
    plan = {"A": [("T", "T1_HEADPHONES"), ("G", "T2_SPEAKERS")], "B": [("G", "T1_HEADPHONES"), ("T", "T2_SPEAKERS")],
            "C": [("T", "T2_SPEAKERS"), ("G", "T1_HEADPHONES")], "D": [("G", "T2_SPEAKERS"), ("T", "T1_HEADPHONES")]}
    for i in range(n):
        pid = f"p{i:03d}"
        person = rng.normal(4.6, 0.7)
        diff = rng.normal(effect_dz * 0.8, 0.8)  # sd of difference = 0.8 -> dz ~ effect_dz
        for period, (cond, task) in enumerate(plan[seqs[i]], start=1):
            latent = person + (diff / 2 if cond == "G" else -diff / 2)
            sid = f"{pid}-{period}"
            items = {}
            for it in TIAS_ITEMS:
                v = int(np.clip(round(latent + rng.normal(0, 0.6)), 1, 7))
                items[it] = 8 - v if it in TIAS_REVERSED else v
                raw.append({"participant_id": pid, "session_id": sid, "block": "POST_TASK", "item_id": it, "value": items[it]})
            trust = np.mean([8 - items[k] if k in TIAS_REVERSED else items[k] for k in TIAS_ITEMS])
            acc = rng.random() < (0.45 + (0.15 if cond == "G" else 0))
            sel = acc or rng.random() < 0.6
            rows.append({"participant_id": pid, "session_id": sid, "sequence": seqs[i], "period": period, "condition": cond, "task_id": task,
                         "excluded": False, "trust_tias12": trust, "trust_stias3": np.mean([items["tias06"], items["tias10"], items["tias11"]]),
                         "distrust5_raw": np.mean([items[k] for k in TIAS_REVERSED]), "purchase_intention3": (trust + rng.normal(0, 0.8)) if sel else np.nan,
                         "decision_confidence": int(np.clip(round(trust + rng.normal(0, 1)), 1, 7)), "selected_any": bool(sel), "chose_recommended": bool(acc and sel),
                         "price_inr": 3800 if sel else np.nan, "task_fit": 80 if sel else np.nan, "messages": int(rng.integers(1, 8)), "decision_seconds": int(rng.integers(60, 400))})
        wide.append({"participant_id": pid, "excluded": False, "preferred_condition": rng.choice(["T", "G", "none"], p=[0.3, 0.5, 0.2]), "manipulation_check": rng.choice(["T", "G", "not_sure"], p=[0.2, 0.6, 0.2])})
    return {"analysis_ready_long": pd.DataFrame(rows), "questionnaire_responses_raw": pd.DataFrame(raw), "analysis_ready_wide": pd.DataFrame(wide)}


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--data", type=Path)
    ap.add_argument("--out", type=Path, default=Path("results"))
    ap.add_argument("--selftest", action="store_true")
    args = ap.parse_args()
    if args.selftest:
        data = synthetic()
        res = analyse(data)
        write_outputs(res, data, args.out)
        print(json.dumps({"H1": res["H1_confirmatory_trust"], "reliability": res.get("reliability_TIAS12")}, indent=2, default=float))
        return
    if not args.data:
        ap.error("--data is required (or use --selftest)")
    data = load(args.data)
    res = analyse(data)
    write_outputs(res, data, args.out)
    print(f"Wrote results to {args.out.resolve()}")


if __name__ == "__main__":
    main()
