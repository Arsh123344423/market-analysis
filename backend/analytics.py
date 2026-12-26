"""Quantitative analytics engine for Crude, Rupee, Nifty 50 & Nifty 500.

All calculations run on returns (log or simple percentage), never raw price
levels (except for an explicit spurious-correlation comparison card).
"""

from __future__ import annotations

import calendar
import csv
import json
from functools import lru_cache
from pathlib import Path
from typing import Literal

import numpy as np
import pandas as pd
from scipy import stats
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import accuracy_score, confusion_matrix, precision_score, recall_score, roc_auc_score
from sklearn.preprocessing import StandardScaler

_BASE_DIR = Path(__file__).resolve().parent
ROOT = _BASE_DIR.parent
DATA_DIR = (
    ROOT / "data"
    if (ROOT / "data" / "compiled" / "market_daily.csv").exists()
    else _BASE_DIR / "data"
)
COMPILED_DIR = DATA_DIR / "compiled"

SERIES_KEYS = ["brent_usd", "usd_inr", "brent_inr", "nifty_50", "nifty_500"]
SERIES_LABELS = {
    "brent_usd": "Brent (USD)",
    "usd_inr": "USD/INR",
    "brent_inr": "Brent (INR)",
    "nifty_50": "Nifty 50",
    "nifty_500": "Nifty 500",
}
SERIES_UNITS = {
    "brent_usd": "$/bbl",
    "usd_inr": "₹/$",
    "brent_inr": "₹/bbl",
    "nifty_50": "pts",
    "nifty_500": "pts",
}

Frequency = Literal["daily", "weekly", "monthly", "annual"]
ReturnType = Literal["log", "pct"]
CrudeBasis = Literal["usd", "inr"]

EVENTS_CSV = DATA_DIR / "market_events.csv"


def _parse_event_window(raw_date: str) -> tuple[pd.Timestamp, pd.Timestamp, int, str]:
    """Parse YYYY, YYYY-MM, or YYYY-MM-DD into (start, end, year, precision)."""
    d = raw_date.strip()
    if len(d) == 4 and d.isdigit():
        y = int(d)
        return pd.Timestamp(f"{y}-01-01"), pd.Timestamp(f"{y}-12-31"), y, "year"
    if len(d) == 7:
        y, m = int(d[:4]), int(d[5:7])
        last = calendar.monthrange(y, m)[1]
        return pd.Timestamp(f"{y}-{m:02d}-01"), pd.Timestamp(f"{y}-{m:02d}-{last:02d}"), y, "month"
    dt = pd.Timestamp(d)
    return dt - pd.Timedelta(days=10), dt + pd.Timedelta(days=15), dt.year, "day"


@lru_cache(maxsize=1)
def load_market_events() -> list[dict]:
    """Load sourced macro events from data/market_events.csv (no hardcoded fabrications)."""
    if not EVENTS_CSV.exists():
        return []
    events: list[dict] = []
    with open(EVENTS_CSV, newline="", encoding="utf-8-sig") as f:
        for row in csv.DictReader(f):
            raw_date = (row.get("date") or "").strip()
            if not raw_date:
                continue
            win_start, win_end, year, precision = _parse_event_window(raw_date)
            urls = [u.strip() for u in (row.get("source_urls") or "").split("|") if u.strip()]
            try:
                rating = float((row.get("impact_rating_out_of_10") or "").strip())
            except ValueError:
                rating = 0.0
            events.append({
                "raw_date": raw_date,
                "date": win_start.strftime("%Y-%m-%d") if precision != "day" else raw_date,
                "window_start": win_start.strftime("%Y-%m-%d"),
                "window_end": win_end.strftime("%Y-%m-%d"),
                "year": year,
                "precision": precision,
                "title": (row.get("event") or "").strip(),
                "summary": (row.get("impact_on_crude_usdinr_nifty") or "").strip(),
                "source_urls": urls,
                "rating": rating,
            })
    return events


def _measure_window(df: pd.DataFrame, start: pd.Timestamp, end: pd.Timestamp) -> dict | None:
    sub = df[(df["date"] >= start) & (df["date"] <= end)]
    if len(sub) == 0:
        return None
    f, l = sub.iloc[0], sub.iloc[-1]
    return {
        "n_days": int(len(sub)),
        "measured_start": f["date"].strftime("%Y-%m-%d"),
        "measured_end": l["date"].strftime("%Y-%m-%d"),
        "brent_usd_chg_pct": round((float(l["brent_usd"]) / float(f["brent_usd"]) - 1) * 100, 1),
        "brent_usd_range": f"${float(sub['brent_usd'].min()):.1f}–${float(sub['brent_usd'].max()):.1f}",
        "usdinr_chg_pct": round((float(l["usd_inr"]) / float(f["usd_inr"]) - 1) * 100, 1),
        "usdinr_range": f"₹{float(sub['usd_inr'].min()):.2f}–₹{float(sub['usd_inr'].max()):.2f}",
        "nifty50_chg_pct": round((float(l["nifty_50"]) / float(f["nifty_50"]) - 1) * 100, 1),
        "nifty500_chg_pct": round((float(l["nifty_500"]) / float(f["nifty_500"]) - 1) * 100, 1),
    }


def compute_ranked_anomalies(start: str | None = None, end: str | None = None) -> dict:
    """First summarize each calendar year, then rate & rank CSV-sourced anomalies
    plus unannotated statistical shocks from market_daily.csv.
    """
    full_df = load_daily_df()
    rets_all = get_returns(full_df, "daily", "log")
    s_ts = pd.to_datetime(start) if start else full_df["date"].min()
    e_ts = pd.to_datetime(end) if end else full_df["date"].max()

    # 1. Year-by-year baseline understanding
    year_map: dict[int, dict] = {}
    for yr, grp in full_df.groupby(full_df["date"].dt.year):
        r_grp = rets_all[rets_all.index.year == yr]
        f, l = grp.iloc[0], grp.iloc[-1]
        year_map[int(yr)] = {
            "year": int(yr),
            "n_days": int(len(grp)),
            "brent_usd_ret_pct": round((float(l["brent_usd"]) / float(f["brent_usd"]) - 1) * 100, 1),
            "brent_usd_peak": round(float(grp["brent_usd"].max()), 1),
            "brent_usd_low": round(float(grp["brent_usd"].min()), 1),
            "usdinr_ret_pct": round((float(l["usd_inr"]) / float(f["usd_inr"]) - 1) * 100, 1),
            "usdinr_peak": round(float(grp["usd_inr"].max()), 2),
            "nifty50_ret_pct": round((float(l["nifty_50"]) / float(f["nifty_50"]) - 1) * 100, 1),
            "nifty500_ret_pct": round((float(l["nifty_500"]) / float(f["nifty_500"]) - 1) * 100, 1),
            "corr_fx_n50": _safe_float(r_grp["usd_inr"].corr(r_grp["nifty_50"]), 3) if len(r_grp) >= 10 else None,
            "corr_brent_inr_n50": _safe_float(r_grp["brent_inr"].corr(r_grp["nifty_50"]), 3) if len(r_grp) >= 10 else None,
            "event_count": 0,
        }

    # 2. Match & verify every event from data/market_events.csv against actual CSV data
    all_events = load_market_events()
    ranked = []
    covered_ranges: list[tuple[pd.Timestamp, pd.Timestamp]] = []
    for ev in all_events:
        ws = pd.Timestamp(ev["window_start"])
        we = pd.Timestamp(ev["window_end"])
        covered_ranges.append((ws, we))
        # Filter overlap when a date range is active (keep pre-dataset CSV rows on unfiltered view)
        is_full_start = s_ts <= full_df["date"].min()
        if (not is_full_start and we < s_ts) or ws > e_ts:
            continue
        yr = ev["year"]
        if yr in year_map:
            year_map[yr]["event_count"] += 1
        measured = _measure_window(full_df, ws, we)
        shock_mag = 0.0
        if measured:
            shock_mag = max(
                abs(measured["brent_usd_chg_pct"]),
                abs(measured["nifty50_chg_pct"]),
                abs(measured["usdinr_chg_pct"]) * 5.0,
            )
        ranked.append({
            **ev,
            "in_dataset": measured is not None,
            "measured": measured,
            "shock_magnitude": round(shock_mag, 1),
            "year_context": year_map.get(yr),
        })

    ranked.sort(key=lambda x: (-x["rating"], -x["shock_magnitude"], x["raw_date"]))
    for i, item in enumerate(ranked, start=1):
        item["rank"] = i

    # 3. Unannotated extreme daily moves from market_daily.csv (no fabricated narrative)
    z_df = rets_all[["brent_usd", "usd_inr", "nifty_50"]].copy()
    for col in ["brent_usd", "usd_inr", "nifty_50"]:
        z_df[f"{col}_z"] = (z_df[col] - z_df[col].mean()) / (z_df[col].std() or 1.0)
    z_df["max_z"] = z_df[["brent_usd_z", "usd_inr_z", "nifty_50_z"]].abs().max(axis=1)
    z_sub = z_df[(z_df.index >= s_ts) & (z_df.index <= e_ts) & (z_df["max_z"] >= 3.5)]
    z_sub = z_sub.sort_values("max_z", ascending=False)

    picked_dates: list[pd.Timestamp] = []
    unexplained = []
    for dt, row in z_sub.iterrows():
        if any(ws <= dt <= we for ws, we in covered_ranges):
            continue
        if any(abs((dt - pdt).days) < 21 for pdt in picked_dates):
            continue
        picked_dates.append(dt)
        ws, we = dt - pd.Timedelta(days=5), dt + pd.Timedelta(days=5)
        driver_col = max(["brent_usd", "usd_inr", "nifty_50"], key=lambda c: abs(row[f"{c}_z"]))
        unexplained.append({
            "date": dt.strftime("%Y-%m-%d"),
            "window_start": max(ws, full_df["date"].min()).strftime("%Y-%m-%d"),
            "window_end": min(we, full_df["date"].max()).strftime("%Y-%m-%d"),
            "driver": SERIES_LABELS[driver_col],
            "z_score": round(float(row[f"{driver_col}_z"]), 1),
            "day_pct": round(float((np.exp(row[driver_col]) - 1) * 100), 1),
            "year": int(dt.year),
            "measured": _measure_window(full_df, ws, we),
        })
        if len(unexplained) >= 6:
            break

    years_in_range = [y for yr, y in sorted(year_map.items()) if s_ts.year <= yr <= e_ts.year]
    return {
        "source_file": "data/market_events.csv",
        "date_range": {"start": s_ts.strftime("%Y-%m-%d"), "end": e_ts.strftime("%Y-%m-%d")},
        "year_summaries": years_in_range,
        "ranked_events": ranked,
        "unexplained_spikes": unexplained,
    }


@lru_cache(maxsize=1)
def load_daily_df() -> pd.DataFrame:
    df = pd.read_csv(COMPILED_DIR / "market_daily.csv", parse_dates=["date"])
    return df.sort_values("date").reset_index(drop=True)


@lru_cache(maxsize=1)
def load_cleaning_log() -> dict:
    with open(COMPILED_DIR / "cleaning_log.json", encoding="utf-8") as f:
        return json.load(f)


@lru_cache(maxsize=1)
def load_data_dictionary() -> list[dict]:
    return pd.read_csv(COMPILED_DIR / "data_dictionary.csv").to_dict(orient="records")


def filter_df(df: pd.DataFrame, start: str | None = None, end: str | None = None) -> pd.DataFrame:
    out = df
    if start:
        out = out[out["date"] >= pd.to_datetime(start)]
    if end:
        out = out[out["date"] <= pd.to_datetime(end)]
    return out.copy().reset_index(drop=True)


def get_returns(df: pd.DataFrame, freq: Frequency = "daily", return_type: ReturnType = "log") -> pd.DataFrame:
    """Return period returns DataFrame indexed by date with columns SERIES_KEYS."""
    rule_map = {"weekly": "W-FRI", "monthly": "ME", "annual": "YE"}
    if freq == "daily":
        lvl = df.set_index("date")[SERIES_KEYS]
    else:
        lvl = df.set_index("date")[SERIES_KEYS].resample(rule_map[freq]).last().dropna()

    if return_type == "log":
        rets = np.log(lvl / lvl.shift(1))
    else:
        rets = lvl.pct_change() * 100.0
    return rets.dropna()


def _safe_float(v: float | int | np.floating | None, digits: int = 4) -> float | None:
    if v is None or (isinstance(v, float) and (np.isnan(v) or np.isinf(v))):
        return None
    if isinstance(v, np.floating) and (np.isnan(v) or np.isinf(v)):
        return None
    return round(float(v), digits)


def ols_stats(x: np.ndarray, y: np.ndarray) -> dict:
    """Simple OLS y = alpha + beta * x with t-stat, p-value, R², correlation."""
    mask = np.isfinite(x) & np.isfinite(y)
    x, y = x[mask], y[mask]
    n = len(x)
    if n < 5 or np.std(x) == 0 or np.std(y) == 0:
        return {"n": int(n), "alpha": None, "beta": None, "r": None, "r2": None, "t_stat": None, "p_value": None}
    res = stats.linregress(x, y)
    t_stat = res.slope / res.stderr if res.stderr and res.stderr > 0 else np.nan
    return {
        "n": int(n),
        "alpha": _safe_float(res.intercept, 5),
        "beta": _safe_float(res.slope, 4),
        "r": _safe_float(res.rvalue, 4),
        "r2": _safe_float(res.rvalue**2, 4),
        "t_stat": _safe_float(t_stat, 2),
        "p_value": _safe_float(res.pvalue, 5),
    }


def granger_f_test(x: np.ndarray, y: np.ndarray, max_lag: int = 5) -> dict:
    """Test whether x Granger-causes y using restricted vs unrestricted OLS F-test."""
    mask = np.isfinite(x) & np.isfinite(y)
    x, y = x[mask], y[mask]
    n_obs = len(y)
    results = []
    for lag in range(1, max_lag + 1):
        T = n_obs - lag
        if T <= 2 * lag + 5:
            continue
        Y = y[lag:]
        Y_lags = np.column_stack([y[lag - i : n_obs - i] for i in range(1, lag + 1)])
        X_lags = np.column_stack([x[lag - i : n_obs - i] for i in range(1, lag + 1)])
        ones = np.ones((T, 1))

        Xr = np.hstack([ones, Y_lags])
        Xu = np.hstack([ones, Y_lags, X_lags])

        br, *_ = np.linalg.lstsq(Xr, Y, rcond=None)
        bu, *_ = np.linalg.lstsq(Xu, Y, rcond=None)
        rss_r = float(np.sum((Y - Xr @ br) ** 2))
        rss_u = float(np.sum((Y - Xu @ bu) ** 2))

        df1 = lag
        df2 = T - (2 * lag + 1)
        if rss_u <= 0 or df2 <= 0:
            continue
        f_stat = ((rss_r - rss_u) / df1) / (rss_u / df2)
        p_val = float(1.0 - stats.f.cdf(f_stat, df1, df2))
        results.append({
            "lag": lag,
            "f_stat": round(f_stat, 3),
            "p_value": round(p_val, 5),
            "significant_5pct": p_val < 0.05,
        })
    best = min(results, key=lambda r: r["p_value"]) if results else None
    return {"lags": results, "best": best}


def compute_summary(start: str | None = None, end: str | None = None, crude_basis: CrudeBasis = "inr") -> dict:
    full_df = load_daily_df()
    df = filter_df(full_df, start, end)
    if len(df) < 30:
        return {"error": "Selected date range needs at least 30 trading days."}

    latest = df.iloc[-1]
    latest_date = latest["date"]
    ytd_df = df[df["date"].dt.year == latest_date.year]
    # Use last close of previous year if available inside full_df
    prev_yr = full_df[full_df["date"].dt.year < latest_date.year]
    ytd_base = prev_yr.iloc[-1] if len(prev_yr) > 0 else ytd_df.iloc[0]

    cards = []
    for k in SERIES_KEYS:
        lv = float(latest[k])
        base = float(ytd_base[k])
        ytd_pct = (lv / base - 1.0) * 100.0 if base else 0.0
        # 1-year change inside full_df relative to latest_date
        full_before = full_df[full_df["date"] <= latest_date]
        idx_1y = max(0, len(full_before) - 252)
        chg_1y = (lv / float(full_before.iloc[idx_1y][k]) - 1.0) * 100.0
        cards.append({
            "key": k,
            "label": SERIES_LABELS[k],
            "unit": SERIES_UNITS[k],
            "level": round(lv, 2),
            "ytd_pct": round(ytd_pct, 2),
            "chg_1y_pct": round(chg_1y, 2),
            "date": latest_date.strftime("%Y-%m-%d"),
            "ytd_base_date": ytd_base["date"].strftime("%Y-%m-%d"),
        })

    # Current 60-day vs full-sample daily correlations
    rets_d = get_returns(df, "daily", "log")
    rets_w = get_returns(df, "weekly", "log")
    last60 = rets_d.tail(60)
    crude_col = "brent_inr" if crude_basis == "inr" else "brent_usd"

    corr_comparisons = []
    pairs = [
        (crude_col, "nifty_50", f"{SERIES_LABELS[crude_col]} vs Nifty 50"),
        (crude_col, "nifty_500", f"{SERIES_LABELS[crude_col]} vs Nifty 500"),
        ("usd_inr", "nifty_50", "USD/INR vs Nifty 50"),
        ("usd_inr", "nifty_500", "USD/INR vs Nifty 500"),
    ]
    for a, b, label in pairs:
        corr_comparisons.append({
            "pair": f"{a}__{b}",
            "label": label,
            "current_60d": _safe_float(last60[a].corr(last60[b]), 3),
            "sample_avg": _safe_float(rets_d[a].corr(rets_d[b]), 3),
            "weekly_avg": _safe_float(rets_w[a].corr(rets_w[b]), 3),
        })

    # Betas (daily & weekly)
    betas = {
        "daily": {
            "nifty_50_to_crude": ols_stats(rets_d[crude_col].values, rets_d["nifty_50"].values),
            "nifty_500_to_crude": ols_stats(rets_d[crude_col].values, rets_d["nifty_500"].values),
            "nifty_50_to_usdinr": ols_stats(rets_d["usd_inr"].values, rets_d["nifty_50"].values),
            "nifty_500_to_usdinr": ols_stats(rets_d["usd_inr"].values, rets_d["nifty_500"].values),
        },
        "weekly": {
            "nifty_50_to_crude": ols_stats(rets_w[crude_col].values, rets_w["nifty_50"].values),
            "nifty_500_to_crude": ols_stats(rets_w[crude_col].values, rets_w["nifty_500"].values),
            "nifty_50_to_usdinr": ols_stats(rets_w["usd_inr"].values, rets_w["nifty_50"].values),
            "nifty_500_to_usdinr": ols_stats(rets_w["usd_inr"].values, rets_w["nifty_500"].values),
        },
    }

    # Dynamic data-backed headline
    r_usd_n50_m = rets_d["brent_usd"].resample("ME").sum().corr(rets_d["nifty_50"].resample("ME").sum()) if len(rets_d) > 60 else rets_w["brent_usd"].corr(rets_w["nifty_50"])
    r_inr_n50_d = rets_d["brent_inr"].corr(rets_d["nifty_50"])
    r_fx_n50 = rets_d["usd_inr"].corr(rets_d["nifty_50"])
    r_fx_n500 = rets_d["usd_inr"].corr(rets_d["nifty_500"])
    last60_c50 = last60[crude_col].corr(last60["nifty_50"])
    fx_w = rets_w["usd_inr"].corr(rets_w["nifty_50"])
    rising_w = rets_w[rets_w[crude_col] > 0]
    r_rising_w = rising_w[crude_col].corr(rising_w["nifty_50"]) if len(rising_w) >= 10 else np.nan
    headline = (
        f"USD/INR is India's steadiest equity stress signal (r = {r_fx_n50:.2f} daily, {fx_w:.2f} weekly vs Nifty 50; "
        f"{r_fx_n500:.2f} daily vs Nifty 500), whereas {SERIES_LABELS[crude_col]} averages near zero/positive "
        f"(daily {r_inr_n50_d if crude_basis == 'inr' else rets_d['brent_usd'].corr(rets_d['nifty_50']):+.2f}) "
        f"and flips negative during rising-crude weeks (r = {r_rising_w:+.2f}) and the 60-day window (r = {last60_c50:+.2f})."
    )

    return {
        "date_range": {
            "start": df["date"].min().strftime("%Y-%m-%d"),
            "end": df["date"].max().strftime("%Y-%m-%d"),
            "trading_days": int(len(df)),
        },
        "full_date_range": {
            "start": full_df["date"].min().strftime("%Y-%m-%d"),
            "end": full_df["date"].max().strftime("%Y-%m-%d"),
        },
        "crude_basis": crude_basis,
        "headline": headline,
        "cards": cards,
        "corr_comparisons": corr_comparisons,
        "betas": betas,
    }


def compute_correlations(
    start: str | None = None,
    end: str | None = None,
    freq: Frequency = "daily",
    return_type: ReturnType = "log",
) -> dict:
    df = filter_df(load_daily_df(), start, end)
    rets = get_returns(df, freq, return_type)
    levels = df[SERIES_KEYS]

    corr_ret = rets.corr()
    corr_lvl = levels.corr()

    # Exact p-values for each pair
    pvals = {}
    for a in SERIES_KEYS:
        pvals[a] = {}
        for b in SERIES_KEYS:
            if a == b:
                pvals[a][b] = 0.0
            elif len(rets) > 3 and rets[a].std() > 0 and rets[b].std() > 0:
                _, p = stats.pearsonr(rets[a].values, rets[b].values)
                pvals[a][b] = _safe_float(p, 5)
            else:
                pvals[a][b] = None

    b_lvl = corr_lvl.loc["brent_inr", "nifty_50"]
    b_ret = corr_ret.loc["brent_inr", "nifty_50"]
    spurious_note = (
        "Trending price levels produce misleadingly high correlations. "
        + (
            f"Level correlation between Brent (INR) and Nifty 50 is {b_lvl:.2f}, "
            f"whereas {freq} return correlation is {b_ret:.2f}."
            if pd.notna(b_lvl) and pd.notna(b_ret)
            else f"Not enough {freq} observations in this selected range — switch to daily or widen the date filter."
        )
    )

    return {
        "frequency": freq,
        "return_type": return_type,
        "n_obs": int(len(rets)),
        "keys": SERIES_KEYS,
        "labels": SERIES_LABELS,
        "matrix": {
            a: {b: _safe_float(corr_ret.loc[a, b], 3) for b in SERIES_KEYS} for a in SERIES_KEYS
        },
        "p_values": pvals,
        "level_matrix": {
            a: {b: _safe_float(corr_lvl.loc[a, b], 3) for b in SERIES_KEYS} for a in SERIES_KEYS
        },
        "spurious_note": spurious_note,
    }


def compute_rolling(
    start: str | None = None,
    end: str | None = None,
    window: int = 60,
    crude_basis: CrudeBasis = "inr",
    return_type: ReturnType = "log",
) -> dict:
    window = max(7, min(252, int(window)))
    df_all = load_daily_df()
    df = filter_df(df_all, start, end)
    rets_all = get_returns(df_all, "daily", return_type)
    crude_col = "brent_inr" if crude_basis == "inr" else "brent_usd"

    rc_c50 = rets_all[crude_col].rolling(window).corr(rets_all["nifty_50"])
    rc_c500 = rets_all[crude_col].rolling(window).corr(rets_all["nifty_500"])
    rc_fx50 = rets_all["usd_inr"].rolling(window).corr(rets_all["nifty_50"])
    rc_c_fx = rets_all[crude_col].rolling(window).corr(rets_all["usd_inr"])

    out_df = pd.DataFrame({
        "date": rets_all.index,
        "crude_nifty50": rc_c50.values,
        "crude_nifty500": rc_c500.values,
        "usdinr_nifty50": rc_fx50.values,
        "crude_usdinr": rc_c_fx.values,
    }).dropna()

    if start:
        out_df = out_df[out_df["date"] >= pd.to_datetime(start)]
    if end:
        out_df = out_df[out_df["date"] <= pd.to_datetime(end)]
    out_df = out_df.reset_index(drop=True)

    if len(out_df) == 0:
        return {
            "window": window,
            "crude_basis": crude_basis,
            "crude_label": SERIES_LABELS[crude_col],
            "stats": {
                "mean": None,
                "std": None,
                "min": None,
                "min_date": None,
                "max": None,
                "max_date": None,
                "pct_negative_days": None,
            },
            "points": [],
            "events": [],
            "anomalies": [],
        }

    # Anomaly detection: |z-score| > 2.0 in crude vs Nifty 50 rolling correlation
    mu = float(out_df["crude_nifty50"].mean())
    sigma = float(out_df["crude_nifty50"].std()) if len(out_df) > 1 and out_df["crude_nifty50"].std() > 0 else 1.0
    out_df["z_score"] = (out_df["crude_nifty50"] - mu) / sigma

    # Also detect sharp regime flips (20-day change > 0.6)
    out_df["delta_20d"] = out_df["crude_nifty50"] - out_df["crude_nifty50"].shift(20)

    anomalies = []
    # Cluster contiguous anomalies within 30 trading days to avoid spam
    last_idx = -999
    cand = out_df[out_df["z_score"].abs() >= 2.0]
    for i, row in cand.iterrows():
        pos = int(i)
        if pos - last_idx >= 30:
            last_idx = pos
            anomalies.append({
                "date": row["date"].strftime("%Y-%m-%d"),
                "value": round(float(row["crude_nifty50"]), 3),
                "z_score": round(float(row["z_score"]), 2),
                "direction": "spike_positive" if row["z_score"] > 0 else "spike_negative",
            })

    # Verify sourced CSV events against actual window in df_all
    verified_events = []
    s_bound = pd.to_datetime(start) if start else df_all["date"].min()
    e_bound = pd.to_datetime(end) if end else df_all["date"].max()
    for ev in load_market_events():
        ev_dt = pd.to_datetime(ev["date"])
        if ev_dt < s_bound or ev_dt > e_bound:
            continue
        win_df = df_all[(df_all["date"] >= pd.Timestamp(ev["window_start"])) & (df_all["date"] <= pd.Timestamp(ev["window_end"]))]
        if len(win_df) < 2:
            continue
        first_row, last_row = win_df.iloc[0], win_df.iloc[-1]
        rc_match = out_df[out_df["date"] >= ev_dt].head(1)
        rc_val = float(rc_match["crude_nifty50"].iloc[0]) if len(rc_match) else None
        verified_events.append({
            **ev,
            "brent_usd_chg_pct": round((float(last_row["brent_usd"]) / float(first_row["brent_usd"]) - 1) * 100, 1),
            "usdinr_chg_pct": round((float(last_row["usd_inr"]) / float(first_row["usd_inr"]) - 1) * 100, 1),
            "nifty50_chg_pct": round((float(last_row["nifty_50"]) / float(first_row["nifty_50"]) - 1) * 100, 1),
            "rolling_corr_at_event": _safe_float(rc_val, 3),
        })

    # Downsample slightly only if > 2000 points? Recharts handles 2600 fine, or step=2 for crispness
    step = 2 if len(out_df) > 1500 else 1
    points = [
        {
            "date": row["date"].strftime("%Y-%m-%d"),
            "crude_nifty50": _safe_float(row["crude_nifty50"], 3),
            "crude_nifty500": _safe_float(row["crude_nifty500"], 3),
            "usdinr_nifty50": _safe_float(row["usdinr_nifty50"], 3),
            "crude_usdinr": _safe_float(row["crude_usdinr"], 3),
        }
        for _, row in out_df.iloc[::step].iterrows()
    ]
    # Ensure very last point is included
    if len(out_df) and points[-1]["date"] != out_df.iloc[-1]["date"].strftime("%Y-%m-%d"):
        last = out_df.iloc[-1]
        points.append({
            "date": last["date"].strftime("%Y-%m-%d"),
            "crude_nifty50": _safe_float(last["crude_nifty50"], 3),
            "crude_nifty500": _safe_float(last["crude_nifty500"], 3),
            "usdinr_nifty50": _safe_float(last["usdinr_nifty50"], 3),
            "crude_usdinr": _safe_float(last["crude_usdinr"], 3),
        })

    return {
        "window": window,
        "crude_basis": crude_basis,
        "crude_label": SERIES_LABELS[crude_col],
        "stats": {
            "mean": _safe_float(mu, 3),
            "std": _safe_float(sigma, 3),
            "min": _safe_float(out_df["crude_nifty50"].min(), 3),
            "min_date": out_df.loc[out_df["crude_nifty50"].idxmin(), "date"].strftime("%Y-%m-%d"),
            "max": _safe_float(out_df["crude_nifty50"].max(), 3),
            "max_date": out_df.loc[out_df["crude_nifty50"].idxmax(), "date"].strftime("%Y-%m-%d"),
            "pct_negative_days": round(float((out_df["crude_nifty50"] < 0).mean() * 100), 1),
        },
        "points": points,
        "events": verified_events,
        "anomalies": anomalies,
    }


def compute_lead_lag(
    start: str | None = None,
    end: str | None = None,
    max_lag: int = 20,
    crude_basis: CrudeBasis = "inr",
    return_type: ReturnType = "log",
) -> dict:
    """Cross-correlation corr(driver_{t-lag}, equity_t).

    Positive lag k > 0 means driver moves k trading days BEFORE equity (leads).
    Negative lag k < 0 means equity moves before driver.
    """
    max_lag = max(5, min(30, int(max_lag)))
    df = filter_df(load_daily_df(), start, end)
    rets = get_returns(df, "daily", return_type)
    crude_col = "brent_inr" if crude_basis == "inr" else "brent_usd"
    n = len(rets)
    sig_band = round(1.96 / np.sqrt(max(n, 1)), 4)

    lags = []
    for k in range(-5, max_lag + 1):
        # shift(k): driver at t-k aligned with equity at t
        c_n50 = rets[crude_col].shift(k).corr(rets["nifty_50"])
        c_n500 = rets[crude_col].shift(k).corr(rets["nifty_500"])
        fx_n50 = rets["usd_inr"].shift(k).corr(rets["nifty_50"])
        fx_n500 = rets["usd_inr"].shift(k).corr(rets["nifty_500"])
        lags.append({
            "lag": k,
            "crude_n50": _safe_float(c_n50, 4),
            "crude_n500": _safe_float(c_n500, 4),
            "usdinr_n50": _safe_float(fx_n50, 4),
            "usdinr_n500": _safe_float(fx_n500, 4),
        })

    # Strongest positive lag (1..max_lag) vs lag 0
    pos_lags = [x for x in lags if x["lag"] >= 1]
    lag0 = next(x for x in lags if x["lag"] == 0)
    peak_crude = max(pos_lags, key=lambda x: abs(x["crude_n50"] or 0))
    peak_fx = max(pos_lags, key=lambda x: abs(x["usdinr_n50"] or 0))

    # Granger causality tests (max 5 trading days)
    granger = {
        "crude_leads_n50": granger_f_test(rets[crude_col].values, rets["nifty_50"].values, max_lag=5),
        "crude_leads_n500": granger_f_test(rets[crude_col].values, rets["nifty_500"].values, max_lag=5),
        "usdinr_leads_n50": granger_f_test(rets["usd_inr"].values, rets["nifty_50"].values, max_lag=5),
        "usdinr_leads_n500": granger_f_test(rets["usd_inr"].values, rets["nifty_500"].values, max_lag=5),
    }

    return {
        "n_obs": int(n),
        "sig_band": sig_band,
        "crude_basis": crude_basis,
        "crude_label": SERIES_LABELS[crude_col],
        "lags": lags,
        "summary": {
            "lag0_crude_n50": lag0["crude_n50"],
            "peak_pos_lag_crude_n50": peak_crude["lag"],
            "peak_pos_corr_crude_n50": peak_crude["crude_n50"],
            "lag0_usdinr_n50": lag0["usdinr_n50"],
            "peak_pos_lag_usdinr_n50": peak_fx["lag"],
            "peak_pos_corr_usdinr_n50": peak_fx["usdinr_n50"],
        },
        "granger": granger,
    }


def compute_regimes(
    start: str | None = None,
    end: str | None = None,
    freq: Frequency = "daily",
    crude_basis: CrudeBasis = "inr",
    return_type: ReturnType = "log",
) -> dict:
    df = filter_df(load_daily_df(), start, end)
    rets = get_returns(df, freq, return_type)
    crude_col = "brent_inr" if crude_basis == "inr" else "brent_usd"

    # Realized volatility regime based on Nifty 50 rolling volatility (20d for daily, 8 for weekly, 6 for monthly)
    vol_win = {"daily": 20, "weekly": 8, "monthly": 6, "annual": 3}[freq]
    n50_vol = rets["nifty_50"].rolling(vol_win, min_periods=max(2, vol_win // 2)).std()
    vol_med = float(n50_vol.median()) if n50_vol.notna().any() else 0.0

    def summarize_mask(name: str, group: str, mask: pd.Series) -> dict:
        sub = rets[mask.reindex(rets.index, fill_value=False)]
        b50 = ols_stats(sub[crude_col].values, sub["nifty_50"].values)
        b500 = ols_stats(sub[crude_col].values, sub["nifty_500"].values)
        fx50 = ols_stats(sub["usd_inr"].values, sub["nifty_50"].values)
        return {
            "group": group,
            "regime": name,
            "n_obs": int(len(sub)),
            "corr_crude_n50": _safe_float(sub[crude_col].corr(sub["nifty_50"]), 3),
            "corr_crude_n500": _safe_float(sub[crude_col].corr(sub["nifty_500"]), 3),
            "corr_usdinr_n50": _safe_float(sub["usd_inr"].corr(sub["nifty_50"]), 3),
            "beta_crude_n50": b50["beta"],
            "beta_crude_n500": b500["beta"],
            "beta_usdinr_n50": fx50["beta"],
            "avg_n50_ret_pct": _safe_float(
                float(sub["nifty_50"].mean()) * (100.0 if return_type == "log" else 1.0), 3
            ),
            "avg_n500_ret_pct": _safe_float(
                float(sub["nifty_500"].mean()) * (100.0 if return_type == "log" else 1.0), 3
            ),
        }

    regimes = [
        summarize_mask("Rising Crude", "Crude Direction", rets[crude_col] > 0),
        summarize_mask("Falling Crude", "Crude Direction", rets[crude_col] <= 0),
        summarize_mask("Weakening INR (USD/INR up)", "Rupee Direction", rets["usd_inr"] > 0),
        summarize_mask("Strengthening INR (USD/INR down)", "Rupee Direction", rets["usd_inr"] <= 0),
        summarize_mask("High Volatility", "Equity Volatility", n50_vol >= vol_med),
        summarize_mask("Low Volatility", "Equity Volatility", n50_vol < vol_med),
    ]

    # Sensitivity matrix: Nifty 50 & Nifty 500 vs Brent USD, Brent INR, USD/INR
    sensitivity = []
    for target in ["nifty_50", "nifty_500"]:
        for driver in ["brent_usd", "brent_inr", "usd_inr"]:
            st = ols_stats(rets[driver].values, rets[target].values)
            sensitivity.append({
                "target": SERIES_LABELS[target],
                "target_key": target,
                "driver": SERIES_LABELS[driver],
                "driver_key": driver,
                **st,
            })

    # Scatter sample (up to 450 evenly spaced points for crisp rendering)
    step = max(1, len(rets) // 450)
    sc = rets.iloc[::step]
    scale = 100.0 if return_type == "log" else 1.0
    scatter = [
        {
            "date": dt.strftime("%Y-%m-%d"),
            "crude": round(float(row[crude_col]) * scale, 3),
            "usdinr": round(float(row["usd_inr"]) * scale, 3),
            "nifty_50": round(float(row["nifty_50"]) * scale, 3),
            "nifty_500": round(float(row["nifty_500"]) * scale, 3),
        }
        for dt, row in sc.iterrows()
    ]

    # Year-by-year stability table
    yearly = []
    rets_d = get_returns(df, "daily", "log")
    for yr, grp in rets_d.groupby(rets_d.index.year):
        if len(grp) < 20:
            continue
        yearly.append({
            "year": int(yr),
            "n_obs": int(len(grp)),
            "corr_brent_usd_n50": _safe_float(grp["brent_usd"].corr(grp["nifty_50"]), 3),
            "corr_brent_inr_n50": _safe_float(grp["brent_inr"].corr(grp["nifty_50"]), 3),
            "corr_usdinr_n50": _safe_float(grp["usd_inr"].corr(grp["nifty_50"]), 3),
            "corr_brent_inr_n500": _safe_float(grp["brent_inr"].corr(grp["nifty_500"]), 3),
            "brent_inr_ret_pct": round(float((np.exp(grp["brent_inr"].sum()) - 1) * 100), 1),
            "nifty_50_ret_pct": round(float((np.exp(grp["nifty_50"].sum()) - 1) * 100), 1),
        })

    return {
        "frequency": freq,
        "return_type": return_type,
        "crude_basis": crude_basis,
        "crude_label": SERIES_LABELS[crude_col],
        "regimes": regimes,
        "sensitivity": sensitivity,
        "scatter": scatter,
        "scatter_line": ols_stats(rets[crude_col].values * scale, rets["nifty_50"].values * scale),
        "yearly": yearly,
    }


@lru_cache(maxsize=1)
def compute_regime_model() -> dict:
    """Out-of-sample stress-regime classifier (trained 2016–2022, tested 2023–2026).

    Predicts whether the NEXT 5 trading days experience a high-stress equity period
    (realized Nifty 50 5d drawdown <= -1.5% OR annualized vol > 20%) using ONLY
    lagged Brent crude & USD/INR features (no look-ahead leakage).
    """
    df = load_daily_df()
    rets = get_returns(df, "daily", "log").copy()

    feat = pd.DataFrame(index=rets.index)
    feat["brent_inr_1d"] = rets["brent_inr"]
    feat["brent_inr_5d"] = rets["brent_inr"].rolling(5).sum()
    feat["brent_inr_20d"] = rets["brent_inr"].rolling(20).sum()
    feat["brent_vol_20d"] = rets["brent_inr"].rolling(20).std()
    feat["usdinr_5d"] = rets["usd_inr"].rolling(5).sum()
    feat["usdinr_20d"] = rets["usd_inr"].rolling(20).sum()
    feat["usdinr_vol_20d"] = rets["usd_inr"].rolling(20).std()
    feat["rolling_corr_60d"] = rets["brent_inr"].rolling(60).corr(rets["nifty_50"])

    # Future 5-day Nifty 50 log return (shifted backward so features strictly precede target)
    fwd_5d_ret = rets["nifty_50"].rolling(5).sum().shift(-5)
    fwd_5d_vol = rets["nifty_50"].rolling(5).std().shift(-5) * np.sqrt(252)
    target = ((fwd_5d_ret <= -0.015) | (fwd_5d_vol >= 0.20)).astype(int)

    combined = feat.copy()
    combined["target"] = target
    combined = combined.dropna()

    feature_cols = list(feat.columns)
    train = combined[combined.index.year <= 2022]
    test = combined[combined.index.year >= 2023]

    scaler = StandardScaler()
    X_train = scaler.fit_transform(train[feature_cols].values)
    X_test = scaler.transform(test[feature_cols].values)
    y_train = train["target"].values
    y_test = test["target"].values

    clf = LogisticRegression(class_weight="balanced", max_iter=500, random_state=42)
    clf.fit(X_train, y_train)
    probs = clf.predict_proba(X_test)[:, 1]
    preds = (probs >= 0.5).astype(int)

    tn, fp, fn, tp = confusion_matrix(y_test, preds).ravel()
    auc = float(roc_auc_score(y_test, probs))
    acc = float(accuracy_score(y_test, preds))
    prec = float(precision_score(y_test, preds, zero_division=0))
    rec = float(recall_score(y_test, preds, zero_division=0))
    base_rate = float(y_test.mean())

    coefs = sorted(
        [{"feature": col, "coef": round(float(c), 3)} for col, c in zip(feature_cols, clf.coef_[0])],
        key=lambda d: abs(d["coef"]),
        reverse=True,
    )

    latest_prob = float(probs[-1])
    latest_date = test.index[-1].strftime("%Y-%m-%d")

    return {
        "model": "Logistic Regression (standardized features, balanced class weights)",
        "target_definition": "Next 5 trading days Nifty 50 return ≤ −1.5% OR annualized vol ≥ 20%",
        "train_period": f"{train.index.min().strftime('%Y-%m-%d')} to {train.index.max().strftime('%Y-%m-%d')} ({len(train)} days)",
        "test_period": f"{test.index.min().strftime('%Y-%m-%d')} to {test.index.max().strftime('%Y-%m-%d')} ({len(test)} days)",
        "metrics_oos": {
            "roc_auc": round(auc, 3),
            "accuracy": round(acc, 3),
            "precision": round(prec, 3),
            "recall": round(rec, 3),
            "stress_base_rate": round(base_rate, 3),
            "always_calm_accuracy": round(1.0 - base_rate, 3),
        },
        "confusion_matrix": {"tn": int(tn), "fp": int(fp), "fn": int(fn), "tp": int(tp)},
        "coefficients": coefs,
        "latest_signal": {
            "date": latest_date,
            "stress_probability": round(latest_prob, 3),
            "label": "Elevated" if latest_prob >= 0.55 else ("Watch" if latest_prob >= 0.40 else "Calm"),
        },
        "verdict": (
            f"Out-of-sample ROC-AUC is {auc:.2f} (0.50 = coin flip). "
            + (
                "Crude & FX features add modest early-warning signal for stress regimes, "
                "primarily useful as a risk-monitoring overlay rather than a standalone market-timing trigger."
                if auc >= 0.58
                else "Predictive power is weak out-of-sample — reinforcing that crude and USD/INR alone cannot reliably time short-term Nifty equity drawdowns."
            )
        ),
    }
