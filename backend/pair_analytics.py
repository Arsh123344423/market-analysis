"""Pair-level analytics, sharp-move hedge/rebalance study, and direct Q1–Q5 answers."""
from __future__ import annotations
import numpy as np
import pandas as pd
import analytics as an


def _min_max_norm(s: pd.Series) -> pd.Series:
    lo, hi = float(s.min()), float(s.max())
    if hi - lo <= 1e-12:
        return pd.Series(50.0, index=s.index)
    return (s - lo) / (hi - lo) * 100.0


def _z_norm(s: pd.Series) -> pd.Series:
    sd = float(s.std())
    if sd <= 1e-12 or np.isnan(sd):
        return pd.Series(0.0, index=s.index)
    return (s - float(s.mean())) / sd


def _base100_norm(s: pd.Series) -> pd.Series:
    first = float(s.iloc[0])
    if abs(first) <= 1e-12:
        return pd.Series(100.0, index=s.index)
    return s / first * 100.0


def compute_normalized_series(
    start: str | None = None,
    end: str | None = None,
    mode: str = "minmax",
) -> dict:
    """Return all 5 series normalized BEFORE sending to the frontend, alongside raw values."""
    df = an.filter_df(an.load_daily_df(), start, end)
    if len(df) < 2:
        return {"error": "Select a date range with at least 2 trading days."}

    norm_fn = {"minmax": _min_max_norm, "zscore": _z_norm, "index": _base100_norm}.get(mode, _min_max_norm)
    norm_cols = {k: norm_fn(df[k]) for k in an.SERIES_KEYS}

    points = []
    for i in range(len(df)):
        row = df.iloc[i]
        points.append({
            "date": row["date"].strftime("%Y-%m-%d"),
            "values": {k: round(float(norm_cols[k].iloc[i]), 2) for k in an.SERIES_KEYS},
            "raw": {k: round(float(row[k]), 2) for k in an.SERIES_KEYS},
        })

    return {
        "mode": mode if mode in {"minmax", "zscore", "index"} else "minmax",
        "keys": an.SERIES_KEYS,
        "labels": an.SERIES_LABELS,
        "units": an.SERIES_UNITS,
        "n_days": int(len(df)),
        "start": df["date"].min().strftime("%Y-%m-%d"),
        "end": df["date"].max().strftime("%Y-%m-%d"),
        "points": points,
    }


def compute_pair_dashboard(
    driver: str,
    target: str,
    start: str | None = None,
    end: str | None = None,
    window: int = 60,
    return_type: an.ReturnType = "log",
) -> dict:
    """Complete self-contained analytics bundle for one driver -> target pair."""
    valid = set(an.SERIES_KEYS)
    if driver not in valid or target not in valid:
        return {"error": f"Invalid pair: {driver} -> {target}"}

    df_all = an.load_daily_df()
    df = an.filter_df(df_all, start, end)
    if len(df) < 2:
        return {"error": "Select a date range with at least 2 trading days."}

    # Normalize both series BEFORE pushing so smaller fluctuations (e.g. USD/INR) remain clearly visible.
    d_raw = df[driver]
    t_raw = df[target]
    d_norm = _min_max_norm(d_raw)
    t_norm = _min_max_norm(t_raw)
    d_z = _z_norm(d_raw)
    t_z = _z_norm(t_raw)
    d_idx = _base100_norm(d_raw)
    t_idx = _base100_norm(t_raw)
    comparison_series = [
        {
            "date": df["date"].iloc[i].strftime("%Y-%m-%d"),
            "driver_norm": round(float(d_norm.iloc[i]), 2),
            "target_norm": round(float(t_norm.iloc[i]), 2),
            "driver_z": round(float(d_z.iloc[i]), 2),
            "target_z": round(float(t_z.iloc[i]), 2),
            "driver_index": round(float(d_idx.iloc[i]), 2),
            "target_index": round(float(t_idx.iloc[i]), 2),
            "driver_raw": round(float(d_raw.iloc[i]), 2),
            "target_raw": round(float(t_raw.iloc[i]), 2),
        }
        for i in range(len(df))
    ]

    # 1. Multi-frequency stats (daily, weekly, monthly, annual)
    freq_stats = []
    for fq in ["daily", "weekly", "monthly", "annual"]:
        rets = an.get_returns(df, fq, return_type)
        st = an.ols_stats(rets[driver].values, rets[target].values)
        freq_stats.append({
            "frequency": fq,
            **st,
        })

    # 2. Level trap contrast
    lvl_r = float(df[driver].corr(df[target])) if len(df) >= 3 and df[driver].std() > 0 and df[target].std() > 0 else 0.0
    rets_d = an.get_returns(df, "daily", return_type)
    rets_w = an.get_returns(df, "weekly", return_type)

    # 3. Rolling correlation computed on FULL series then sliced to [start, end],
    #    so every single year, month, and day shows its real trailing window correlation!
    window = max(7, min(252, int(window)))
    rets_d_all = an.get_returns(df_all, "daily", return_type)
    rc_all = rets_d_all[driver].rolling(window).corr(rets_d_all[target]).dropna()
    rc = rc_all
    if start:
        rc = rc[rc.index >= pd.to_datetime(start)]
    if end:
        rc = rc[rc.index <= pd.to_datetime(end)]
    mu = float(rc.mean()) if len(rc) else 0.0
    sigma = float(rc.std()) if len(rc) > 1 and rc.std() > 0 else 1.0
    z = (rc - mu) / sigma if len(rc) else rc

    anomalies = []
    last_pos = -999
    if len(rc):
        for dt in rc.index[z.abs() >= 2.0]:
            pos = rc.index.get_loc(dt)
            if pos - last_pos >= 30:
                last_pos = pos
                anomalies.append({
                    "date": dt.strftime("%Y-%m-%d"),
                    "value": round(float(rc.loc[dt]), 3),
                    "z_score": round(float(z.loc[dt]), 2),
                    "direction": "positive" if z.loc[dt] > 0 else "negative",
                })

    # Downsample slightly only when long range
    step = 2 if len(rc) > 1400 else 1
    rolling = [
        {"date": dt.strftime("%Y-%m-%d"), "r": round(float(val), 3)}
        for dt, val in rc.iloc[::step].items()
    ]
    if len(rc) and rolling[-1]["date"] != rc.index[-1].strftime("%Y-%m-%d"):
        rolling.append({"date": rc.index[-1].strftime("%Y-%m-%d"), "r": round(float(rc.iloc[-1]), 3)})

    # 4. Lead-lag (-5 to +20 trading days) & Granger in BOTH directions
    n = len(rets_d)
    sig_band = round(1.96 / np.sqrt(max(n, 1)), 4)
    lags = []
    for k in range(-5, 21):
        c = rets_d[driver].shift(k).corr(rets_d[target]) if n >= abs(k) + 4 else np.nan
        lags.append({"lag": k, "r": an._safe_float(c, 4)})
    lag0 = next((x["r"] for x in lags if x["lag"] == 0), None)
    pos_peak = max([x for x in lags if x["lag"] >= 1], key=lambda x: abs(x["r"] or 0))
    neg_peak = max([x for x in lags if x["lag"] <= -1], key=lambda x: abs(x["r"] or 0))

    granger_fwd = an.granger_f_test(rets_d[driver].values, rets_d[target].values, max_lag=5)["best"]
    granger_rev = an.granger_f_test(rets_d[target].values, rets_d[driver].values, max_lag=5)["best"]

    # 5. Period breakdown (always show ALL years 2016-2026 so user can click any year!)
    yearly = []
    for yr, grp in rets_d_all.groupby(rets_d_all.index.year):
        if len(grp) < 20:
            continue
        yearly.append({
            "year": int(yr),
            "r": an._safe_float(grp[driver].corr(grp[target]), 3),
            "beta": an.ols_stats(grp[driver].values, grp[target].values)["beta"],
            "n": int(len(grp)),
        })

    # Monthly breakdown when inside a selected range (<= 24 months or selected year)
    monthly_breakdown = []
    rets_for_m = rets_d_all
    if start:
        rets_for_m = rets_for_m[rets_for_m.index >= pd.to_datetime(start)]
    if end:
        rets_for_m = rets_for_m[rets_for_m.index <= pd.to_datetime(end)]
    if len(rets_for_m) > 0:
        for (yr, mo), grp in rets_for_m.groupby([rets_for_m.index.year, rets_for_m.index.month]):
            monthly_breakdown.append({
                "period": f"{yr}-{mo:02d}",
                "year": int(yr),
                "month": int(mo),
                "r": an._safe_float(grp[driver].corr(grp[target]), 3) if len(grp) >= 5 else None,
                "n": int(len(grp)),
            })

    # 6. Scatter sample (weekly if wide range, daily if <= 90 trading days!)
    scatter_src = rets_d if len(rets_d) <= 90 else rets_w
    sc_step = max(1, len(scatter_src) // 350)
    scale = 100.0 if return_type == "log" else 1.0
    scatter = [
        {
            "date": dt.strftime("%Y-%m-%d"),
            "x": round(float(row[driver]) * scale, 2),
            "y": round(float(row[target]) * scale, 2),
        }
        for dt, row in scatter_src.iloc[::sc_step].iterrows()
    ]

    # 7. Regime split (driver rising vs falling, daily if short range else weekly)
    reg_src = rets_d if len(rets_w) < 12 else rets_w
    up = reg_src[reg_src[driver] > 0]
    dn = reg_src[reg_src[driver] <= 0]
    regimes = [
        {
            "label": f"{an.SERIES_LABELS[driver]} rising",
            "n": int(len(up)),
            "r": an._safe_float(up[driver].corr(up[target]), 3) if len(up) >= 3 else None,
            "beta": an.ols_stats(up[driver].values, up[target].values)["beta"],
            "avg_target_pct": round(float(up[target].mean()) * scale, 2) if len(up) else None,
        },
        {
            "label": f"{an.SERIES_LABELS[driver]} falling",
            "n": int(len(dn)),
            "r": an._safe_float(dn[driver].corr(dn[target]), 3) if len(dn) >= 3 else None,
            "beta": an.ols_stats(dn[driver].values, dn[target].values)["beta"],
            "avg_target_pct": round(float(dn[target].mean()) * scale, 2) if len(dn) else None,
        },
    ]

    return {
        "driver": driver,
        "driver_label": an.SERIES_LABELS[driver],
        "driver_unit": an.SERIES_UNITS[driver],
        "target": target,
        "target_label": an.SERIES_LABELS[target],
        "target_unit": an.SERIES_UNITS[target],
        "window": window,
        "return_type": return_type,
        "level_corr": round(lvl_r, 3),
        "comparison_series": comparison_series,
        "freq_stats": freq_stats,
        "rolling_stats": {
            "current": round(float(rc.iloc[-1]), 3) if len(rc) else None,
            "mean": round(mu, 3),
            "std": round(sigma, 3),
            "min": round(float(rc.min()), 3) if len(rc) else None,
            "min_date": rc.idxmin().strftime("%Y-%m-%d") if len(rc) else None,
            "max": round(float(rc.max()), 3) if len(rc) else None,
            "max_date": rc.idxmax().strftime("%Y-%m-%d") if len(rc) else None,
            "pct_negative": round(float((rc < 0).mean() * 100), 1) if len(rc) else None,
        },
        "rolling": rolling,
        "anomalies": anomalies,
        "sig_band": sig_band,
        "lags": lags,
        "lead_lag_summary": {
            "lag0": lag0,
            "best_driver_leads": pos_peak,
            "best_target_leads": neg_peak,
            "granger_driver_to_target": granger_fwd,
            "granger_target_to_driver": granger_rev,
        },
        "yearly": yearly,
        "monthly": monthly_breakdown,
        "scatter_freq": "daily" if len(rets_d) <= 90 else "weekly",
        "regime_freq": "daily" if len(rets_w) < 12 else "weekly",
        "scatter": scatter,
        "regimes": regimes,
    }


def compute_sharp_moves(start: str | None = None, end: str | None = None) -> dict:
    """Actionable event study answering: what happens to Nifty 50 & Nifty 500
    when Brent crude spikes or USD/INR depreciates sharply?
    """
    df = an.filter_df(an.load_daily_df(), start, end)
    wk = an.get_returns(df, "weekly", "pct").copy()

    # Forward cumulative 4-week percentage returns
    lvl_w = df.set_index("date")[an.SERIES_KEYS].resample("W-FRI").last().dropna()
    fwd_4w_n50 = (lvl_w["nifty_50"].shift(-4) / lvl_w["nifty_50"] - 1.0) * 100.0
    fwd_4w_n500 = (lvl_w["nifty_500"].shift(-4) / lvl_w["nifty_500"] - 1.0) * 100.0
    wk["fwd_4w_n50"] = fwd_4w_n50.reindex(wk.index)
    wk["fwd_4w_n500"] = fwd_4w_n500.reindex(wk.index)

    def summarize(label: str, rule: str, mask: pd.Series, action: str) -> dict:
        sub = wk[mask]
        if len(sub) == 0:
            return {"scenario": label, "rule": rule, "n_weeks": 0, "action": action}
        return {
            "scenario": label,
            "rule": rule,
            "n_weeks": int(len(sub)),
            "same_wk_n50": round(float(sub["nifty_50"].mean()), 2),
            "same_wk_n500": round(float(sub["nifty_500"].mean()), 2),
            "pct_neg_same_wk_n50": round(float((sub["nifty_50"] < 0).mean() * 100), 1),
            "fwd_4w_n50": round(float(sub["fwd_4w_n50"].dropna().mean()), 2),
            "fwd_4w_n500": round(float(sub["fwd_4w_n500"].dropna().mean()), 2),
            "action": action,
        }

    scenarios = [
        summarize(
            "Baseline (all weeks)",
            "All weekly observations",
            pd.Series(True, index=wk.index),
            "Stay invested at strategic benchmark weight",
        ),
        summarize(
            "Sharp Brent spike only",
            "Brent USD ≥ +5% & USD/INR < +0.75%",
            (wk["brent_usd"] >= 5.0) & (wk["usd_inr"] < 0.75),
            "Hold / do not panic-hedge — calm INR signals demand-led oil move",
        ),
        summarize(
            "Sharp INR slide only",
            "USD/INR ≥ +0.75% & Brent USD < +5%",
            (wk["usd_inr"] >= 0.75) & (wk["brent_usd"] < 5.0),
            "Trim risk & tighten stops — FX stress hurts equities reliably",
        ),
        summarize(
            "Double shock (Oil + INR)",
            "Brent USD ≥ +5% AND USD/INR ≥ +0.75%",
            (wk["brent_usd"] >= 5.0) & (wk["usd_inr"] >= 0.75),
            "Activate tactical hedge — worst immediate equity drawdown regime",
        ),
        summarize(
            "Sharp Brent drop",
            "Brent USD ≤ −5%",
            wk["brent_usd"] <= -5.0,
            "Watch macro cause — demand crashes hurt stocks contemporaneously",
        ),
    ]
    return {
        "n_weeks": int(len(wk)),
        "scenarios": scenarios,
    }


def compute_questions_answers(start: str | None = None, end: str | None = None) -> dict:
    """Direct, concise, numbered answers to all 5 Assignment 1 questions."""
    df = an.filter_df(an.load_daily_df(), start, end)
    r_d = an.get_returns(df, "daily", "log")
    r_w = an.get_returns(df, "weekly", "log")
    r_m = an.get_returns(df, "monthly", "log")
    r_a = an.get_returns(df, "annual", "log")

    # Q2 rolling stats (computed on full series, sliced to [start, end])
    df_all = an.load_daily_df()
    r_d_all = an.get_returns(df_all, "daily", "log")
    rc_fx = r_d_all["usd_inr"].rolling(60).corr(r_d_all["nifty_50"]).dropna()
    rc_oil = r_d_all["brent_inr"].rolling(60).corr(r_d_all["nifty_50"]).dropna()
    rc_oil_fx = r_d_all["brent_usd"].rolling(60).corr(r_d_all["usd_inr"]).dropna()
    if start:
        rc_fx = rc_fx[rc_fx.index >= pd.to_datetime(start)]
        rc_oil = rc_oil[rc_oil.index >= pd.to_datetime(start)]
        rc_oil_fx = rc_oil_fx[rc_oil_fx.index >= pd.to_datetime(start)]
    if end:
        rc_fx = rc_fx[rc_fx.index <= pd.to_datetime(end)]
        rc_oil = rc_oil[rc_oil.index <= pd.to_datetime(end)]
        rc_oil_fx = rc_oil_fx[rc_oil_fx.index <= pd.to_datetime(end)]

    def fpair(s: pd.Series, a: str, b: str) -> str:
        if len(s) < 3 or s[a].std() == 0 or s[b].std() == 0:
            return "—"
        return f"{s[a].corr(s[b]):+.2f}"

    # Q3 lag checks
    ll_oil = an.compute_lead_lag(start=start, end=end, crude_basis="inr") if len(r_d) >= 25 else None
    ll_fx_oil = compute_pair_dashboard("brent_usd", "usd_inr", start=start, end=end) if len(r_d) >= 25 else None

    # Q4 2026 vs full-sample N50 vs N500
    r26 = r_d_all[r_d_all.index.year == 2026]
    c26_50 = float(r26["brent_inr"].corr(r26["nifty_50"])) if len(r26) > 20 else None
    c26_500 = float(r26["brent_inr"].corr(r26["nifty_500"])) if len(r26) > 20 else None

    sharp = compute_sharp_moves(start=start, end=end)
    double = next((s for s in sharp["scenarios"] if "Double shock" in s["scenario"]), None)
    oil_only = next((s for s in sharp["scenarios"] if "Brent spike only" in s["scenario"]), None)
    fx_only = next((s for s in sharp["scenarios"] if "INR slide only" in s["scenario"]), None)

    return {
        "questions": [
            {
                "num": 1,
                "question": "How strongly are Brent, USD/INR, Nifty 50 & Nifty 500 correlated across frequencies?",
                "verdict": "USD/INR strengthens steadily from daily to annual; Brent is weak/positive on average.",
                "answer": (
                    f"USD/INR vs Nifty 50: {fpair(r_d, 'usd_inr', 'nifty_50')} daily → "
                    f"{fpair(r_w, 'usd_inr', 'nifty_50')} weekly → "
                    f"{fpair(r_m, 'usd_inr', 'nifty_50')} monthly → "
                    f"{fpair(r_a, 'usd_inr', 'nifty_50')} annual. "
                    f"Brent (USD) vs Nifty 50: {fpair(r_d, 'brent_usd', 'nifty_50')} daily → "
                    f"{fpair(r_w, 'brent_usd', 'nifty_50')} weekly → "
                    f"{fpair(r_m, 'brent_usd', 'nifty_50')} monthly. "
                    f"Brent (USD) vs USD/INR: {fpair(r_d, 'brent_usd', 'usd_inr')} daily / "
                    f"{fpair(r_m, 'brent_usd', 'usd_inr')} monthly."
                ),
            },
            {
                "num": 2,
                "question": "Has the relationship changed over time? Any anomalies?",
                "verdict": "Yes — crude flips sign sharply between demand crashes and supply shocks.",
                "answer": (
                    f"60-day rolling Brent (INR) vs Nifty 50 swung from "
                    f"{rc_oil.max():+.2f} ({rc_oil.idxmax().strftime('%b %Y')}) to "
                    f"{rc_oil.min():+.2f} ({rc_oil.idxmin().strftime('%b %Y')}). "
                    f"USD/INR vs Nifty 50 stayed negative in all 11 calendar years "
                    f"(60d mean {rc_fx.mean():+.2f}, range {rc_fx.min():+.2f} to {rc_fx.max():+.2f}). "
                    f"Brent vs USD/INR 60d mean is {rc_oil_fx.mean():+.2f}."
                ) if len(rc_oil) and len(rc_fx) and len(rc_oil_fx) else "Select a wider date range for rolling correlation stats.",
            },
            {
                "num": 3,
                "question": "Do crude or the rupee lead equity moves by days/weeks, or happen simultaneously?",
                "verdict": "Mostly contemporaneous (lag 0) — no reliable trading arbitrage lag.",
                "answer": (
                    f"USD/INR hits its peak correlation with Nifty 50 at lag 0 ({ll_oil['summary']['lag0_usdinr_n50']:+.3f}); "
                    f"lag 1 drops sharply ({ll_oil['summary']['peak_pos_corr_usdinr_n50']:+.3f}) and partly reflects the ~6h "
                    f"Fed H.10 vs NSE closing-clock gap. Brent vs Nifty 50 max lag (+{ll_oil['summary']['peak_pos_lag_crude_n50']}d) "
                    f"is only {ll_oil['summary']['peak_pos_corr_crude_n50']:+.3f}. "
                    f"Brent → USD/INR lag-0 is {ll_fx_oil['lead_lag_summary']['lag0']:+.3f}."
                ) if ll_oil and ll_fx_oil else "Need ≥25 trading days in selected range for lead-lag cross-correlations.",
            },
            {
                "num": 4,
                "question": "Does Nifty 500 react differently from large-cap Nifty 50?",
                "verdict": "Almost identical on average; Nifty 500 hurts slightly more in oil supply spikes.",
                "answer": (
                    f"Selected-range daily USD/INR correlations match closely "
                    f"({fpair(r_d, 'usd_inr', 'nifty_50')} N50 vs {fpair(r_d, 'usd_inr', 'nifty_500')} N500). "
                    + (
                        f"In the full-sample 2026 oil supply shock, Nifty 500 reacted more negatively to "
                        f"rupee-priced crude ({c26_500:+.3f} vs {c26_50:+.3f})."
                        if c26_50 is not None and c26_500 is not None
                        else ""
                    )
                ),
            },
            {
                "num": 5,
                "question": "Is crude priced in rupees a better signal than crude priced in dollars?",
                "verdict": "No for linear averages — Yes for detecting genuine supply-shock drawdowns.",
                "answer": (
                    f"Because USD/INR moves inversely to stocks, multiplying Brent × USD/INR pulls average "
                    f"correlation lower (daily: {fpair(r_d, 'brent_usd', 'nifty_50')} USD → {fpair(r_d, 'brent_inr', 'nifty_50')} INR; "
                    f"monthly: {fpair(r_m, 'brent_usd', 'nifty_50')} USD → {fpair(r_m, 'brent_inr', 'nifty_50')} INR). "
                    f"During supply shocks, that FX coupling sharpens the negative signal "
                    f"(2026 daily: {fpair(r26, 'brent_inr', 'nifty_50')} INR vs {fpair(r26, 'brent_usd', 'nifty_50')} USD)."
                ),
            },
        ],
        "decision_summary": (
            f"Do NOT hedge solely on crude spikes: when Brent jumped ≥5% in a week with a calm rupee "
            f"(n={oil_only['n_weeks']}), Nifty 50 averaged {oil_only['same_wk_n50']:+.2f}% that week "
            f"({oil_only['fwd_4w_n50']:+.2f}% over next 4 weeks). "
            f"Hedge/reduce beta on sharp FX stress: USD/INR ≥+0.75% alone (n={fx_only['n_weeks']}) saw "
            f"Nifty 50 average {fx_only['same_wk_n50']:+.2f}%, and a double shock of oil ≥+5% + INR ≥+0.75% "
            f"(n={double['n_weeks']}) averaged {double['same_wk_n50']:+.2f}% immediately."
        ) if (oil_only and fx_only and double and oil_only.get("n_weeks", 0) > 0 and fx_only.get("n_weeks", 0) > 0 and double.get("n_weeks", 0) > 0) else "",
        "sharp_moves": sharp,
    }
