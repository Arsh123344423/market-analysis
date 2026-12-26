# Crude, Rupee & Nifty Correlation Dashboard

Full-stack macro-markets research dashboard analyzing **10.7 years** of aligned public market data (`2016-04-18` to `2026-12-18`, **2,492 common trading days**) across **Brent Crude (USD & INR)**, **USD/INR**, **Nifty 50 (PRI)**, and **Nifty 500 (PRI)**. Built to help an Indian equity investment committee decide whether to hedge or rebalance exposure when crude oil or the rupee moves sharply.

> **Headline Finding:** **USD/INR is India's steadiest equity-stress signal**, moving inversely to Nifty 50 in **all 11 calendar years** (`r = -0.325` daily, `-0.396` weekly, `-0.522` monthly with `R² = 27.2%`, `-0.734` annual). By contrast, **Brent crude averages slightly positive on returns** (`+0.053` INR / `+0.084` USD daily; `+0.255` INR / `+0.300` USD monthly) because global demand shocks move oil and stocks together — yet **flips sharply negative during supply-shock regimes** (`r = -0.186` in rising-crude weeks; `-0.197` Nifty 50 / `-0.228` Nifty 500 daily in 2026).

## Key Features


- **Reproducible ETL pipeline** (`backend/build_dataset.py`) compiling raw NSE India and FRED CSVs into an aligned daily CSV, multi-sheet Excel workbook, data dictionary, and JSON audit log.
- **Multi-frequency & level-trap correlation heatmap** (`daily`, `weekly`, `monthly`, `annual`, plus raw price `Levels` toggle to expose spurious trend correlation).
- **Normalized multi-series comparison** (`0–100` min–max, `Z-score`, and `Base 100` modes) with toggleable series and drag-to-select date range analysis.
- **Pair-level deep dives** (`USD/INR ↔ Crude`, `Crude ↔ Nifty`, `USD/INR ↔ Nifty`) with lead-lag cross-correlations (`-5` to `+20` trading days), Granger causality F-tests, return scatters, rising/falling regime splits, and clickable year/month drill-downs.
- **Meaningful, verified AI integration**:
  - Deterministic natural-language query engine (`backend/query_engine.py`) executing parsed questions directly in Pandas (`0` hallucinated numbers).
  - Range/chart explanation via Gemini (`google-genai` Interactions API) with optional Google Search grounding and verified CSV fallback.
  - Out-of-sample Logistic Regression stress-regime classifier trained on `2016–2022` and tested on unseen `2023–2026` data.

---

## Table of Contents

- [Answers to All 5 Assignment Questions](#answers-to-all-5-assignment-questions)
  - [Q1. Correlation Strength Across Frequencies](#q1-correlation-strength-across-frequencies)
  - [Q2. Stability Over Time & Detected Anomalies](#q2-stability-over-time--detected-anomalies)
  - [Q3. Lead-Lag & Causality](#q3-lead-lag--causality)
  - [Q4. Nifty 500 vs Nifty 50 Sensitivity](#q4-nifty-500-vs-nifty-50-sensitivity)
  - [Q5. Crude in INR vs Crude in USD](#q5-crude-in-inr-vs-crude-in-usd)
  - [Regime Comparison & Sharp-Move Decision Study](#regime-comparison--sharp-move-decision-study)
  - [Out-of-Sample Stress Model (AI Check)](#out-of-sample-stress-model-ai-check)
  - [Investment Committee Recommendation & Known Limits](#investment-committee-recommendation--known-limits)
- [Dashboard Elements & Assignment Audit](#dashboard-elements--assignment-audit)
- [Tech Stack](#tech-stack)
- [Prerequisites](#prerequisites)
- [Getting Started](#getting-started)
- [Architecture Overview](#architecture-overview)
- [Environment Variables](#environment-variables)
- [Available Scripts & Commands](#available-scripts--commands)
- [Testing & Verification](#testing--verification)
- [Deployment](#deployment)
- [Troubleshooting](#troubleshooting)
- [Deliverables & Supporting Docs](#deliverables--supporting-docs)

---

## Answers to All 5 Assignment Questions

All figures below are computed directly from `data/compiled/market_daily.csv` (`2016-04-18` to `2026-12-18`, `2,492` aligned trading days) using **log returns** $\ln(P_t / P_{t-1})$ unless explicitly labeled as raw price levels or simple percentage returns.

**Snapshot as of latest aligned date (`2026-12-18`):**

| Series | Unit | Start (`2016-04-18`) | Latest (`2026-12-18`) | YTD % (vs `2025-12-31`) | 1Y % (252 trading days) |
| --- | --- | ---: | ---: | ---: | ---: |
| **Brent (USD)** | `$/bbl` | `$41.64` | `$90.39` | `+47.33%` | `+41.72%` |
| **USD/INR** | `₹/$` | `₹66.42` | `₹92.31` | `+2.75%` | `+4.21%` |
| **Brent (INR)** | `₹/bbl` | `₹2,765.73` | `₹8,343.90` | `+51.39%` | `+47.69%` |
| **Nifty 50 (PRI)** | `pts` | `7,914.70` | `25,728.55` | `-1.53%` | `-1.24%` |
| **Nifty 500 (PRI)** | `pts` | `6,635.05` | `24,122.05` | `+1.05%` | `+0.90%` |

---

### Q1. Correlation Strength Across Frequencies

> *How strongly are the returns of Brent crude, USD/INR, the Nifty 50 and the Nifty 500 correlated, at daily, weekly, monthly and annual frequency?*

**Answer:** USD/INR has a strong, statistically consistent **inverse** correlation with Indian equities that strengthens monotonically from daily to annual horizons. Brent crude has a **weak-to-moderate positive** average return correlation at daily and monthly horizons (and near zero weekly), because global demand shocks (e.g., 2020 crash and 2021 recovery) push both oil and equities in the same direction.

#### Summary vs Nifty 50 & Nifty 500 (Log Returns)

| Pair | Daily (`n = 2,491`) | Weekly (`n = 556`) | Monthly (`n = 128`) | Annual (`n = 10`)* | Raw Levels (Spurious Trap) |
| --- | ---: | ---: | ---: | ---: | ---: |
| **USD/INR vs Nifty 50** | `-0.325` | `-0.396` | `-0.522` | `-0.734` | `+0.916` |
| **USD/INR vs Nifty 500** | `-0.323` | `-0.385` | `-0.512` | `-0.804` | `+0.915` |
| **Brent (USD) vs Nifty 50** | `+0.084` | `+0.021` | `+0.300` | `+0.145` | `+0.584` |
| **Brent (USD) vs Nifty 500** | `+0.073` | `+0.031` | `+0.294` | `+0.255` | `+0.573` |
| **Brent (INR) vs Nifty 50** | `+0.053` | `-0.021` | `+0.255` | `+0.018` | `+0.736` |
| **Brent (INR) vs Nifty 500** | `+0.043` | `-0.011` | `+0.249` | `+0.121` | `+0.731` |
| **Brent (USD) vs USD/INR** | `-0.015` | `+0.090` | `+0.034` | `-0.362` | `+0.563` |
| **Nifty 50 vs Nifty 500** | `+0.977` | `+0.975` | `+0.979` | `+0.941` | `+0.996` |

*\*Annual sample has only `n = 10` full calendar-year returns and is descriptive only; rely on daily, weekly, and monthly frequencies for statistical inference.*

> **Why returns, not price levels?** Raw price levels trend upward over 10.7 years, creating misleadingly high correlations: USD/INR vs Nifty 50 looks `+0.916` on levels even though their actual daily return correlation is `-0.325` (opposite sign!). Similarly, Brent (INR) vs Nifty 50 drops from `+0.736` on levels to `+0.053` on daily returns.

#### Full Correlation Matrices by Frequency

**Daily Log Returns (`n = 2,491`):**

| | Brent (USD) | USD/INR | Brent (INR) | Nifty 50 | Nifty 500 |
| --- | ---: | ---: | ---: | ---: | ---: |
| **Brent (USD)** | `1.000` | `-0.015` | `+0.996` | `+0.084` | `+0.073` |
| **USD/INR** | `-0.015` | `1.000` | `+0.079` | `-0.325` | `-0.323` |
| **Brent (INR)** | `+0.996` | `+0.079` | `1.000` | `+0.053` | `+0.043` |
| **Nifty 50** | `+0.084` | `-0.325` | `+0.053` | `1.000` | `+0.977` |
| **Nifty 500** | `+0.073` | `-0.323` | `+0.043` | `+0.977` | `1.000` |

**Weekly Log Returns (`W-FRI`, `n = 556`):**

| | Brent (USD) | USD/INR | Brent (INR) | Nifty 50 | Nifty 500 |
| --- | ---: | ---: | ---: | ---: | ---: |
| **Brent (USD)** | `1.000` | `+0.090` | `+0.994` | `+0.021` | `+0.031` |
| **USD/INR** | `+0.090` | `1.000` | `+0.195` | `-0.396` | `-0.385` |
| **Brent (INR)** | `+0.994` | `+0.195` | `1.000` | `-0.021` | `-0.011` |
| **Nifty 50** | `+0.021` | `-0.396` | `-0.021` | `1.000` | `+0.975` |
| **Nifty 500** | `+0.031` | `-0.385` | `-0.011` | `+0.975` | `1.000` |

**Monthly Log Returns (`ME`, `n = 128`):**

| | Brent (USD) | USD/INR | Brent (INR) | Nifty 50 | Nifty 500 |
| --- | ---: | ---: | ---: | ---: | ---: |
| **Brent (USD)** | `1.000` | `+0.034` | `+0.997` | `+0.300` | `+0.294` |
| **USD/INR** | `+0.034` | `1.000` | `+0.117` | `-0.522` | `-0.512` |
| **Brent (INR)** | `+0.997` | `+0.117` | `1.000` | `+0.255` | `+0.249` |
| **Nifty 50** | `+0.300` | `-0.522` | `+0.255` | `1.000` | `+0.979` |
| **Nifty 500** | `+0.294` | `-0.512` | `+0.249` | `+0.979` | `1.000` |

**Annual Log Returns (`YE`, `n = 10`):**

| | Brent (USD) | USD/INR | Brent (INR) | Nifty 50 | Nifty 500 |
| --- | ---: | ---: | ---: | ---: | ---: |
| **Brent (USD)** | `1.000` | `-0.362` | `+0.985` | `+0.145` | `+0.255` |
| **USD/INR** | `-0.362` | `1.000` | `-0.198` | `-0.734` | `-0.804` |
| **Brent (INR)** | `+0.985` | `-0.198` | `1.000` | `+0.018` | `+0.121` |
| **Nifty 50** | `+0.145` | `-0.734` | `+0.018` | `1.000` | `+0.941` |
| **Nifty 500** | `+0.255` | `-0.804` | `+0.121` | `+0.941` | `1.000` |

---

### Q2. Stability Over Time & Detected Anomalies

> *Has the relationship changed over time? Detect any anomalies.*

**Answer:** **Yes — dramatically for crude oil, much less so for USD/INR.**
- **USD/INR vs Nifty 50** stayed **negative in every single calendar year (11 of 11)** from 2016 through 2026 (ranging from `-0.089` in the calm 2023 bull market to `-0.434` in 2020 and `-0.451` in 2026). Current 60-day correlation (`2026-12-18`) is **`-0.546`**, even stronger than the 10-year daily average of `-0.325`.
- **Brent (INR) vs Nifty 50** is **structurally unstable**:
  - **60-day rolling correlation:** mean `+0.022`, SD `0.176`, ranged from **`+0.699`** (`2020-03-18`, COVID demand collapse) to **`-0.513`** (`2026-07-10`, supply shock). Negative on `43.6%` of days.
  - **180-day rolling correlation:** mean `+0.020`, SD `0.111`, ranged from **`+0.533`** (`2020-03-18`) to **`-0.229`** (`2026-11-04`). Negative on `52.4%` of days.
  - **Current 60-day correlation (`2026-12-18`):** `-0.153` (Nifty 50) and `-0.221` (Nifty 500).

#### Statistical Anomaly Clusters (`|z-score| ≥ 2.0` on 60-day Brent INR vs Nifty 50, 30-day min spacing)

| Date | 60d `r` | `z-score` | Direction | Macro Context |
| --- | ---: | ---: | --- | --- |
| `2020-03-09` | `+0.593` | `+3.25` | Positive spike | COVID-19 demand collapse & Saudi-Russia price war (Nifty 50 low `7,610.25` on `2020-03-23`; Brent Spot low `$9.12` on `2020-04-21`) |
| `2021-11-08` | `+0.377` | `+2.02` | Positive spike | Post-COVID global reflation / demand-led rally |
| `2021-12-23` | `+0.490` | `+2.66` | Positive spike | Omicron demand scare moving crude & equities together |
| `2022-03-11` | `-0.330` | `-2.00` | Negative spike | Russia–Ukraine supply shock (Brent USD surged to `$133.18` on `2022-03-08`) |
| `2026-06-30` | `-0.392` | `-2.35` | Negative spike | 2026 oil–FX double shock (Brent peaked `$138.21` on `2026-04-07`; USD/INR peaked `₹96.82` on `2026-05-20`) |
| `2026-08-26` | `-0.341` | `-2.06` | Negative spike | Persistent supply-shock pressure on Indian equities |
| `2026-10-29` | `-0.370` | `-2.23` | Negative spike | Extended equity drawdown (Nifty 50 trough `22,231.80` on `2026-10-08`) |

*(Note: For March 2022 specifically, the 60-day rolling correlation vs **Nifty 500** averaged `-0.276` for Brent INR and `-0.217` for Brent USD, ending at `-0.324` / `-0.274` on `2022-03-31`.)*

#### Year-by-Year Daily Log-Return Correlations (`2016–2026`)

| Year | Days (`n`) | USD/INR vs Nifty 50 | Brent (INR) vs Nifty 50 | Brent (USD) vs Nifty 50 |
| --- | ---: | ---: | ---: | ---: |
| 2016 | 168 | `-0.392` | `+0.023` | `+0.070` |
| 2017 | 237 | `-0.284` | `-0.022` | `+0.026` |
| 2018 | 231 | `-0.398` | `+0.023` | `+0.115` |
| 2019 | 234 | `-0.287` | `-0.019` | `+0.030` |
| 2020 | 237 | `-0.434` | `+0.161` | `+0.181` |
| 2021 | 231 | `-0.210` | `+0.249` | `+0.275` |
| 2022 | 232 | `-0.324` | `-0.066` | `-0.033` |
| 2023 | 231 | `-0.089` | `+0.081` | `+0.090` |
| 2024 | 232 | `-0.340` | `-0.046` | `-0.026` |
| 2025 | 234 | `-0.275` | `-0.040` | `0.000` |
| 2026 | 224 | `-0.451` | `-0.197` | `-0.166` |

*(Data note: `data/market_events.csv` logs an external blog's USD/INR figure of `96.66` on `2026-10-08` and `96.64` in May 2026; the aligned FRED Federal Reserve H.10 series `DEXINUS` records `96.78` on `2026-10-08` and `96.82` on `2026-05-20` due to spot vs noon-buying-rate methodology.)*

---

### Q3. Lead-Lag & Causality

> *Do moves in crude or the rupee lead equity moves by days or weeks, or only happen at the same time?*

**Answer:** **Mostly contemporaneous (`lag 0`)** — there is no strong, exploitable multi-day lead-lag signal for mechanical trading. (95% significance noise band for `n = 2,491` is **`±0.0393`**.)

| Pair | Lag-0 `r` (Same Day) | Strongest Positive Lag (`+1` to `+20d`) | Best Granger F-Test (lags `1–5`) | Significant (5%)? | Practical Interpretation |
| --- | ---: | --- | --- | :---: | --- |
| **USD/INR → Nifty 50** | **`-0.3247`** | Lag `+1d`: `-0.0626` | Lag `1`: `F = 16.471`, `p = 0.00005` | Yes | Mostly same-day; part of the tiny lag-1 spillover reflects the **~6-hour closing-clock gap** (`Fed H.10 12:00 ET` vs `NSE 15:30 IST`). |
| **USD/INR → Nifty 500** | **`-0.3234`** | — | Lag `1`: `F = 13.448`, `p = 0.00025` | Yes | Same timezone caveat applies. |
| **Brent (INR) → Nifty 50** | `+0.0530` | Lag `+15d`: `+0.0814` | Lag `5`: `F = 3.338`, `p = 0.00522` | Yes | Statistically detectable at lag 5, but `|r| < 0.09` is too small for standalone timing. |
| **Brent (INR) → Nifty 500** | `+0.0428` | — | Lag `5`: `F = 3.108`, `p = 0.00842` | Yes | Too small to trade mechanically after costs. |
| **Brent (USD) → Nifty 50** | `+0.0838` | Lag `+15d`: `+0.0804` | Lag `3`: `F = 4.742`, `p = 0.00266` | Yes | Weak lagged signal; contemporaneous demand shocks dominate. |
| **Brent (USD) → Nifty 500** | `+0.0735` | — | Lag `5`: `F = 3.249`, `p = 0.00629` | Yes | Same conclusion. |

> **Correlation ≠ causation:** Both USD/INR and Indian equities respond jointly to global risk appetite, US Treasury yields, Fed expectations, and FPI/FII flows. Granger causality measures predictive precedence in linear lags, not true structural causation.

---

### Q4. Nifty 500 vs Nifty 50 Sensitivity

> *Does the broader market (Nifty 500) react differently from large caps (Nifty 50)?*

**Answer:** **Almost identically over the full 10.7-year sample**, with **slightly sharper negative sensitivity in Nifty 500 during acute supply-shock stress (2026)**.

| Sensitivity Metric (OLS Beta `β`, Log Returns) | Nifty 50 | Nifty 500 | Notes |
| --- | ---: | ---: | --- |
| Daily `β` to **USD/INR** | `-1.0580` (`R² = 10.5%`, `t = -17.13`) | `-1.0538` (`R² = 10.5%`, `t = -17.05`) | Virtually identical |
| Weekly `β` to **USD/INR** | `-1.2891` (`R² = 15.7%`, `t = -10.15`) | `-1.2816` (`R² = 14.9%`, `t = -9.83`) | Virtually identical |
| Daily `β` to **Brent (INR)** | `+0.0163` (`R² = 0.3%`, `p = 0.008`) | `+0.0131` (`R² = 0.2%`, `p = 0.033`) | Near zero on full sample |
| Weekly `β` to **Brent (INR)** | `-0.0073` (`R² = 0.0%`, `p = 0.621`) | `-0.0037` (`R² = 0.0%`, `p = 0.804`) | Statistically indistinguishable from zero |
| Daily `β` to **Brent (USD)** | `+0.0258` (`R² = 0.7%`, `p < 0.001`) | `+0.0226` (`R² = 0.5%`, `p < 0.001`) | Slightly lower beta on N500 |
| Weekly `β` to **Brent (USD)** | `+0.0076` (`R² = 0.1%`, `p = 0.614`) | `+0.0111` (`R² = 0.1%`, `p = 0.466`) | Statistically indistinguishable from zero |
| **2026 daily `r` to Brent (INR)** | `-0.197` | **`-0.228`** | Broader market hurt slightly more in supply stress |
| **2026 daily `r` to Brent (USD)** | `-0.166` | **`-0.199`** | Broader market hurt slightly more in supply stress |
| **Current 60d `r` (`2026-12-18`) to Brent (INR)** | `-0.153` | **`-0.221`** | Gap widened in late 2026 |
| **Current 60d `r` (`2026-12-18`) to USD/INR** | **`-0.546`** | `-0.449` | Large caps reflect FPI outflows slightly more acutely |

*(The two indices correlate at `+0.977` daily and `+0.975` weekly because Nifty 50 represents the dominant free-float weight inside Nifty 500.)*

---

### Q5. Crude in INR vs Crude in USD

> *Is crude priced in rupees a better signal for Indian equities than crude priced in dollars?*

**Answer:** **No for full-sample linear averages — Yes as a supply-shock warning gauge.**

Multiplying `brent_usd × usd_inr` mechanically blends two distinct signals:
- In calm/demand-led periods, USD/INR weakens when equities fall, which **pulls Brent (INR) correlation lower** than Brent (USD):
  - Daily vs Nifty 50: `+0.084` (USD) → **`+0.053` (INR)**
  - Weekly vs Nifty 50: `+0.021` (USD) → **`-0.021` (INR)**
  - Monthly vs Nifty 50: `+0.300` (USD) → **`+0.255` (INR)**
- During **supply-shock stress**, that exact FX coupling **amplifies the downside warning signal**:
  - 2026 daily vs Nifty 50: `-0.166` (USD) → **`-0.197` (INR)**
  - 2026 daily vs Nifty 500: `-0.199` (USD) → **`-0.228` (INR)**
  - Latest 60d (`2026-12-18`) vs Nifty 50: `-0.112` (USD) → **`-0.153` (INR)**
  - Latest 60d (`2026-12-18`) vs Nifty 500: `-0.189` (USD) → **`-0.221` (INR)**

> **Method note:** When analyzing **`USD/INR ↔ Crude`**, always use **Brent (USD)** — using Brent (INR) creates mechanical endogeneity because `USD/INR` is inside the formula.

---

### Regime Comparison & Sharp-Move Decision Study

#### Weekly Regime Splits (Log Returns, Brent in INR)

| Dimension | Regime | `n` (weeks) | Crude–N50 `r` | Crude–N50 `β` | FX–N50 `r` | FX–N50 `β` | Avg N50 Return |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| **Crude Direction** | Rising Crude | 298 | **`-0.186`** | `-0.089` | `-0.424` | `-1.287` | `+0.231%` |
| **Crude Direction** | Falling Crude | 258 | **`+0.096`** | `+0.048` | `-0.375` | `-1.325` | `+0.191%` |
| **Rupee Direction** | Weakening INR (`USD/INR` up) | 308 | `-0.020` | `-0.007` | `-0.343` | `-1.727` | **`-0.271%`** |
| **Rupee Direction** | Strengthening INR (`USD/INR` down) | 248 | `+0.089` | `+0.029` | `-0.292` | `-1.164` | **`+0.813%`** |
| **Volatility** | High Volatility (≥ median) | 277 | `-0.023` | `-0.009` | **`-0.447`** | **`-1.700`** | `+0.183%` |
| **Volatility** | Low Volatility (< median) | 276 | `-0.019` | `-0.005` | **`-0.307`** | **`-0.662`** | `+0.248%` |

Key takeaways:
- In **high-volatility weeks**, the USD/INR–Nifty beta **more than doubles** (`-0.662` → `-1.700`).
- **Rising crude weeks** flip crude–equity correlation negative (`-0.186` vs `+0.096` falling).

#### Actionable Sharp-Move Event Study (`n = 556` weeks, Simple % Returns)

| Scenario | Trigger Rule | Weeks (`n`) | Same-Wk N50 | Same-Wk N500 | % Weeks N50 < 0 | Fwd 4w N50 | Suggested Action |
| --- | --- | ---: | ---: | ---: | ---: | ---: | --- |
| Baseline | All weeks | 556 | `+0.24%` | `+0.26%` | `42.4%` | `+0.97%` | Stay invested at strategic weight |
| Sharp Brent spike only | Brent USD `≥ +5%` & FX `< +0.75%` | 67 | **`+0.37%`** | `+0.43%` | `43.3%` | `+1.37%` | Do not panic-hedge — calm INR signals demand-led move |
| Sharp INR slide only | USD/INR `≥ +0.75%` & Brent `< +5%` | 53 | **`-1.20%`** | `-1.29%` | `62.3%` | `-0.20%` | Trim risk / tighten stops — FX stress reliably hurts equities |
| Double shock (Oil + INR) | Brent `≥ +5%` **AND** FX `≥ +0.75%` | 16 | **`-1.63%`** | `-1.51%` | `68.8%` | `+3.59%` | Activate tactical hedge immediately; watch mean-reversion |
| Sharp Brent drop | Brent USD `≤ -5%` | 80 | `-0.01%` | `-0.03%` | `48.8%` | `+0.16%` | Diagnose macro cause (demand crash hurts contemporaneously) |

---

### Out-of-Sample Stress Model (AI Check)

`compute_regime_model()` in `backend/analytics.py` trains a standardized, balanced **Logistic Regression** classifier strictly on `2016-07-15` to `2022-12-30` (`1,511` days) using **8 lagged Brent/FX features** to predict whether the **next 5 trading days** experience equity stress (`Nifty 50 return ≤ -1.5%` OR `annualized vol ≥ 20%`).

Evaluated strictly out-of-sample on unseen `2023-01-03` to `2026-12-18` (`921` days):

| Metric | Value | Interpretation |
| --- | ---: | --- |
| **ROC-AUC** | **`0.502`** | Essentially a coin flip (`0.50 = random`) |
| **Accuracy** | `66.7%` | Lower than always-calm baseline (`78.7%`) |
| **Precision / Recall** | `0.264` / `0.316` | High false-positive rate (`TN=552, FP=173, FN=134, TP=62`) |
| **Stress base rate** | `21.3%` | Share of unseen test days in stress |
| **Latest signal (`2026-12-18`)** | `55.6%` (`Elevated`) | Driven mainly by `brent_vol_20d` (`coef = +0.748`) and `usdinr_20d` (`+0.231`) |

Reporting this negative out-of-sample result honestly directly reinforces the investment committee decision **not** to use lagged crude/FX moves as a mechanical equity-timing trigger.

---

### Investment Committee Recommendation & Known Limits

**Recommendations:**
1. **Monitor USD/INR first** as the primary macro stress indicator — it stayed negative in all 11 calendar years and intensifies during high volatility (`β = -1.70`).
2. **Do not auto-hedge every oil rally.** Distinguish demand-led spikes (calm INR, `+0.37%` avg Nifty 50 week) from supply shocks where **Brent (INR) surges alongside rupee depreciation** (`-1.63%` avg Nifty 50 week).
3. **Avoid short-horizon market timing from crude/FX lags.** Small cross-correlations (`|r| < 0.09`) and out-of-sample `ROC-AUC = 0.502` confirm lagged oil/FX cannot reliably predict next-week drawdowns.

**Known Limits & Biases:**
- **Price Return Index (PRI):** NSE historical archive provides PRI continuously back to 2016 without dividends (~`1.2–1.5%/yr` level drift; negligible impact on daily/weekly correlations).
- **Holiday alignment:** Strict inner join drops `155` NSE days (US/UK holidays) and `128` FRED days (India holidays) to prevent artificial zero-return forward-fills.
- **Timezone gap:** NSE closes at `15:30 IST` (`10:00 UTC`), Fed H.10 `DEXINUS` is a `12:00 ET` noon buying rate, and Europe Brent Spot reflects London close (~`5–7h` async lag).
- **Brent vs WTI:** Europe Brent Spot (`DCOILBRENTEU`) stayed strictly positive in April 2020 (min `$9.12/bbl` on `2020-04-21`), avoiding WTI May 2020 futures' negative-price log-return failure.
- **End-date truncation:** `DEXINUS` ends `2026-12-18` vs NSE `2026-12-24`, so the aligned dataset stops at `2026-12-18`.

---

## Dashboard Elements & Assignment Audit

Audit of every required element from `Assignment 1.pdf` against the **actual current codebase** (`frontend/src/` and `backend/main.py`):

| Assignment Element (PDF p.3) | Expected Content | Status in Current UI | Backend Support | Implementation Notes |
| --- | --- | :---: | :---: | --- |
| **1. Headline** | Main finding in one sentence with key number, visible first | **Complete** | `GET /api/summary` | `OverallView.tsx` renders the dynamic headline banner at the very top with `₹ Crude` / `$ Crude` toggle. |
| **2. Key metrics** | Latest level & YTD % per series; current 60d corr vs 10y avg; Nifty betas to crude & USD/INR | **Complete** | `GET /api/summary` | `OverallView.tsx` renders 5 KPI level/YTD/1Y cards plus the 60d-vs-sample-average correlation table and daily/weekly OLS beta table. |
| **3. Correlation heatmap** | All series, toggle for daily, weekly, and monthly returns | **Complete** | `GET /api/correlations` | `OverallView.tsx` covers all 5 series with `daily`, `weekly`, `monthly`, **`annual`**, plus **`Levels`** (spurious trap) toggle, p-value tooltips, and inline `Ask AI`. |
| **4. Rolling correlation chart** | Line chart over 10 years, with major events marked on the timeline | **Complete** | `GET /api/rolling` & `PairResponse.rolling` | `OverallView.tsx` renders `60d`/`180d` rolling correlations (`Crude vs N50`, `Crude vs N500`, `USD/INR vs N50`) with vertical macro-event markers and clickable event pills showing verified moves & sources. `PairDashboardView.tsx` also plots the pair rolling chart with anomaly dots. |
| **5. Lead-lag chart** | Correlation at each lag showing whether crude or rupee moves first | **Complete** | `PairResponse.lags` & `GET /api/lead-lag` | `PairDashboardView.tsx` plots lags `-5` to `+20` trading days with ±95% bands, significance coloring, Granger F-test forward/reverse best p-values, and timezone caveat. |
| **6. Drill-down** | Filters for date range, return frequency, and crude in USD vs INR | **Complete** | All endpoints accept `start`, `end`, `freq`, `return_type`, `driver`/`crude_basis` | Header bar supports Year (`2016–2026`), Month (`Jan–Dec`), exact `start`/`end` dates, Reset, and **`Log ret` / `% ret`**. Frequency toggle is on the heatmap. USD vs INR crude toggle is on `Overall`, `USD/INR ↔ Crude`, and `Crude ↔ Nifty`. |
| **7. Commentary** | Short takeaways & IC recommendation, AI-assisted and checked | **Complete** | `POST /api/explain-range`, `POST /api/query`, `GET /api/qa-summary` | `OverallView.tsx` renders the IC decision summary, weekly sharp-move playbook table, and collapsible Q1–Q5 answers; every chart also has inline `Ask AI`, and `AiDrawer` provides verified Pandas Q&A + ML stress check. |
| **8. Data notes** | Sources, date range, last refresh, and known limits | **Complete** | `GET /api/data-notes` | Accessible via **Data** button → `DataDrawer`: sources, date range, **last refresh (`generated_at_utc`)**, holiday drops, PRI rationale, data dictionary, known limits, and download buttons. |

### Additional PDF Checks

| Requirement (PDF p.2–3) | Status | Notes |
| --- | :---: | --- |
| **10+ years daily/monthly data (Apr 2016+)** | Complete | `2016-04-18` to `2026-12-18` (`2,492` trading days, `128` monthly returns). |
| **Derived INR crude (`Brent × USD/INR`)** | Complete | Computed as `brent_inr` in `backend/build_dataset.py`. |
| **Holiday handling & PRI vs TRI rationale** | Complete | Documented in `cleaning_log.json`, `data_dictionary.csv`, `DataDrawer`, and this README. |
| **Regime comparison: high vs low volatility** | Complete | `PairDashboardView.tsx` renders all 3 regime groups (Rising/Falling driver + Rupee Direction + **High/Low Volatility** via `GET /api/regimes`). |
| **Compiled dataset (CSV + Excel) & dictionary** | Complete | `data/compiled/market_daily.csv`, `market_analysis_dataset.xlsx`, `data_dictionary.csv`, `cleaning_log.json`. |
| **Rebuild script** | Complete | `backend/build_dataset.py`. |
| **One-page insight brief** | Complete | `docs/INSIGHT_BRIEF.md`. |
| **AI usage note** | Complete | `docs/AI_USAGE_NOTE.md`. |
| **10-minute presentation** | Outline only | `docs/PRESENTATION_OUTLINE.md` exists as Markdown (convert to slides if a `.pptx`/`.pdf` deck is required). |

---

## Tech Stack

- **Backend**: Python 3.10+ (verified on Python `3.14.4`), FastAPI `>=0.115`, Uvicorn `>=0.32`, Pydantic `>=2.9`
- **Analytics & ETL**: Pandas `>=2.2`, NumPy `>=2.0`, SciPy `>=1.14`, scikit-learn `>=1.5`, OpenPyXL `>=3.1`
- **AI Integration**: `google-genai >=3.8.0` (Gemini Interactions API with optional Google Search grounding) + deterministic Pandas parser fallback
- **Frontend**: React `18.3.1`, TypeScript `5.6.3`, Vite `6.0.5`, Tailwind CSS `3.4.16`, Recharts `2.15.0`, `lucide-react` `0.468.0`
- **Data Storage**: Local flat-file CSV/JSON/XLSX datasets (no external database required)
- **Deployment**: Single-server FastAPI app serving both `/api/*` and the compiled static React SPA (`frontend/dist`); Docker recommended for containerized deploys (no `Dockerfile` currently checked in)

---

## Prerequisites

- **Python** `3.10+` with `venv` module (verified with `3.14.4`)
- **Node.js** `18+` (verified with `v22.22.1`) and **npm**
- **Optional:** A Google Gemini API key (`GEMINI_API_KEY`) to enable live AI range explanations (all charts, statistics, downloads, and the deterministic Q&A drawer work without any API key)

---

## Getting Started

Follow these steps on a fresh machine to rebuild the dataset, build the frontend, and start the dashboard.

### 1. Enter the Project Directory

```bash
cd "market analysis"
```

### 2. Set Up Python Virtual Environment & Backend Dependencies

```bash
python3 -m venv .venv
.venv/bin/pip install --upgrade pip
.venv/bin/pip install -r backend/requirements.txt
```

### 3. Install Frontend Dependencies

```bash
cd frontend
npm install
cd ..
```

### 4. Configure Environment Variables (Optional)

Copy `.env.example` to `.env` only if you want live Gemini explanations:

```bash
cp .env.example .env
# Then edit .env and set GEMINI_API_KEY
```

`.env` is already listed in `.gitignore`. Without `GEMINI_API_KEY`, the dashboard still runs fully and falls back to verified CSV facts and tagged events in `data/market_events.csv`.

### 5. Build (or Rebuild) the Compiled Dataset

```bash
.venv/bin/python backend/build_dataset.py
```

Expected output:

```text
Built .../data/compiled/market_daily.csv: 2492 aligned days (2016-04-18 to 2026-12-18), dropped NSE=155, dropped FRED=128
```

This generates:
- `data/compiled/market_daily.csv`
- `data/compiled/market_analysis_dataset.xlsx` (6 sheets: `Cleaning_Summary`, `Data_Dictionary`, `Daily_Aligned`, `Weekly_Returns`, `Monthly_Returns`, `Annual_Returns`)
- `data/compiled/data_dictionary.csv`
- `data/compiled/cleaning_log.json`

### 6. Build the Frontend Production Bundle

```bash
cd frontend && npm run build && cd ..
```

This outputs the compiled static site into `frontend/dist/`.

### 7. Start the Application

**Single-server production mode (FastAPI + static React bundle):**

```bash
.venv/bin/uvicorn --app-dir backend main:app --host 127.0.0.1 --port 8000
```

Open [http://127.0.0.1:8000](http://127.0.0.1:8000) in your browser.

**Development mode with hot reload (two terminals):**

```bash
# Terminal 1: FastAPI backend with auto-reload
.venv/bin/uvicorn --app-dir backend main:app --port 8000 --reload

# Terminal 2: Vite dev server (proxies /api -> http://127.0.0.1:8000)
cd frontend && npm run dev
```

Open [http://localhost:5173](http://localhost:5173) in your browser.

---

## Architecture Overview

### Directory Structure

```text
market analysis/
├── Assignment 1.pdf                  # Original assignment brief & evaluation rubric
├── README.md                         # Project documentation, Q1–Q5 answers & audit
├── .env                              # Local secrets (gitignored; GEMINI_API_KEY)
├── .gitignore                        # Ignores .env and .env.* (keeps !.env.example)
├── backend/
│   ├── requirements.txt              # Python dependencies
│   ├── build_dataset.py              # Reproducible ETL pipeline (raw CSVs -> compiled/)
│   ├── analytics.py                  # Core metrics, correlations, rolling, lag, Granger, ML model
│   ├── pair_analytics.py             # Series normalization, pair bundle, sharp-move study, Q1–Q5
│   ├── query_engine.py               # Deterministic NL Pandas parser + Gemini range explainer
│   └── main.py                       # FastAPI app, REST endpoints, downloads & SPA serving
├── data/
│   ├── brend crude/DCOILBRENTEU.csv  # Raw FRED / U.S. EIA Europe Brent Spot (USD/bbl)
│   ├── usd_inr change/DEXINUS.csv    # Raw FRED / Fed H.10 USD/INR noon buying rate
│   ├── nifty 50/                     # 11 raw yearly NSE India Nifty 50 (PRI) CSVs
│   ├── nifty 500/                    # 11 raw yearly NSE India Nifty 500 (PRI) CSVs
│   ├── market_events.csv             # 13 sourced macro/geopolitical events (2016–2026)
│   ├── NIFTY 50_combined.csv         # Pre-merged raw Nifty 50 CSV
│   ├── NIFTY 500_combined.csv        # Pre-merged raw Nifty 500 CSV
│   └── compiled/
│       ├── market_daily.csv          # Aligned daily prices, OHLC, log & % returns (2,492 rows)
│       ├── market_analysis_dataset.xlsx # Multi-sheet Excel deliverable
│       ├── data_dictionary.csv       # Field definitions, sources, units & derivations
│       └── cleaning_log.json         # Audit log: drops, dedupes, sanity checks, limits
├── docs/
│   ├── INSIGHT_BRIEF.md              # One-page investment committee insight brief
│   ├── AI_USAGE_NOTE.md              # AI methodology & verification log
│   └── PRESENTATION_OUTLINE.md       # 10-minute presentation outline
└── frontend/
    ├── package.json                  # npm scripts & React/Recharts dependencies
    ├── vite.config.ts                # Dev server on :5173 with /api proxy to :8000
    ├── tsconfig.json                 # TypeScript configuration
    ├── tailwind.config.js            # Tailwind dark theme palette & fonts
    ├── dist/                         # Built static SPA served by FastAPI
    └── src/
        ├── main.tsx                  # React entry point
        ├── index.css                 # Base dark theme & utility classes
        ├── api.ts                    # Typed REST API client & response interfaces
        ├── App.tsx                   # Header, 4-tab nav, year/month/day date bar, drawers
        └── components/
            ├── OverallView.tsx       # Normalized multi-series line chart + heatmap
            ├── PairDashboardView.tsx # 5 KPI cards, 2-line chart, lag bars, scatter, regime, yearly grid
            ├── Drawers.tsx           # AiDrawer (Pandas Q&A + ML check) & DataDrawer (audit + downloads)
            └── InlineAiBox.tsx       # Inline Gemini/CSV explanation panel with citations
```

### Data Flow

```text
Raw CSVs (NSE Nifty 50/500 + FRED Brent & USD/INR)
  └─▶ backend/build_dataset.py (dedupe 2024-12-23, inner join, derive brent_inr & returns)
        └─▶ data/compiled/market_daily.csv (+ xlsx, data_dictionary.csv, cleaning_log.json)
              └─▶ backend/analytics.py & pair_analytics.py (lru_cache DataFrame in memory)
                    └─▶ backend/main.py (FastAPI /api/* + SPA static fallback)
                          └─▶ frontend/src/ (React + Recharts + typed fetch client)
```

### FastAPI Endpoints Reference

| Method & Path | Query / Body Params | Description | Used by UI? |
| --- | --- | --- | :---: |
| `GET /api/health` | — | Row count, date bounds, `ai_enabled` boolean | Health check |
| `GET /api/series` | `start`, `end`, `mode` (`minmax` \| `zscore` \| `index`) | Normalized 5-series data + raw values | Yes (`OverallView`) |
| `GET /api/correlations` | `start`, `end`, `freq`, `return_type` (`log` \| `pct`) | Return matrix, exact p-values, raw level matrix | Yes (`OverallView`) |
| `GET /api/pair` | `driver`, `target`, `start`, `end`, `window`, `return_type` | Full pair bundle (normalized lines, freq stats, rolling, lags, Granger, yearly/monthly, scatter, regime) | Yes (`PairDashboardView`) |
| `GET /api/regime-model` | — | Out-of-sample Logistic Regression metrics & latest signal | Yes (`AiDrawer`) |
| `GET /api/data-notes` | — | `cleaning_log.json` + `data_dictionary.csv` | Yes (`DataDrawer`) |
| `POST /api/query` | `{ "question": string }` | Deterministic Pandas NL query engine | Yes (`AiDrawer`) |
| `POST /api/explain-range` | `{ "start", "end", "driver?", "target?", "question?" }` | Gemini range explainer with Google Search fallback to CSV | Yes (`InlineAiBox`) |
| `GET /api/download/{filename}` | `market_daily.csv`, `data_dictionary.csv`, `cleaning_log.json`, `market_analysis_dataset.xlsx` | Direct download of compiled deliverables | Yes (`DataDrawer`) |
| `GET /api/summary` | `start`, `end`, `crude_basis` (`inr` \| `usd`) | Dynamic headline, 5 KPI cards (level/YTD/1y), 60d vs avg, betas | Yes (`OverallView`) |
| `GET /api/rolling` | `start`, `end`, `window`, `crude_basis`, `return_type` | Rolling correlations + anomalies + verified events | Yes (`OverallView`) |
| `GET /api/lead-lag` | `start`, `end`, `max_lag`, `crude_basis`, `return_type` | Full lead-lag cross-correlations + 4 Granger tests | Standalone API |
| `GET /api/regimes` | `start`, `end`, `freq`, `crude_basis`, `return_type` | All 3 regime splits (Crude, INR, **High/Low Vol**) + sensitivity + yearly | Yes (`PairDashboardView`) |
| `GET /api/anomalies` | `start`, `end` | Ranked macro events + unannotated extreme `\|z\| ≥ 3.5` spikes | Standalone API |
| `GET /api/sharp-moves` | `start`, `end` | Weekly sharp oil/FX shock event study + fwd 4w returns | Via `/api/qa-summary` |
| `GET /api/qa-summary` | `start`, `end` | Structured Q1–Q5 answers + decision summary | Yes (`OverallView`) |

### Data Hygiene & Cleaning Summary (`data/compiled/cleaning_log.json`)

- **Sources:**
  - `brent_usd`: FRED / U.S. EIA `DCOILBRENTEU` (`2,798` raw rows → `74` missing `'.'` markers dropped → `2,724` valid)
  - `usd_inr`: FRED / Federal Reserve H.10 `DEXINUS` (`2,796` raw rows → `119` missing `'.'` markers dropped → `2,677` valid)
  - `nifty_50` & `nifty_500`: 11 yearly NSE India Historical Index Archive CSVs each (`2,652` raw rows → `1` exact duplicate date `2024-12-23` removed with `0` conflicts → `2,651` valid each)
- **Alignment:** Strict inner join on common non-null trading days (`2016-04-18` to `2026-12-18` = **`2,492` days**). Dropped `155` NSE days (US/UK holidays) and `128` FRED days (India holidays). No forward-fill is used.
- **Sanity assertions enforced on build:** strictly positive prices, zero NaNs in levels, monotonic unique dates, `high ≥ low` on both indices, `0` Nifty 50 close-outside-HL anomalies.
- **Derived fields:** `brent_inr = brent_usd * usd_inr`, `*_log_ret = ln(P_t / P_{t-1})`, `*_pct_ret = (P_t / P_{t-1} - 1) * 100`.
- **Index version:** **Price Return Index (PRI)** — continuous back to 2016 from NSE archive; excludes ~`1.2–1.5%/yr` dividend yield drift with minimal impact (`< ~0.005`) on daily/weekly/monthly return correlations.

---

## Environment Variables

| Variable | Required? | Default | Description |
| --- | :---: | --- | --- |
| `GEMINI_API_KEY` | Optional | — | Enables live Gemini explanations in `POST /api/explain-range`. Read from process env first, then project root `.env`. |
| `GEMINI_MODEL` | Optional | `gemini-3.5-flash-lite` | Overrides the Gemini model used by `backend/query_engine.py`. |

No database, Redis, or market-data provider API key is required.

---

## Available Scripts & Commands

| Command | Description |
| --- | --- |
| `.venv/bin/python backend/build_dataset.py` | Rebuild all compiled CSV, XLSX, data dictionary, and audit log files |
| `.venv/bin/uvicorn --app-dir backend main:app --port 8000` | Start single-server production app (API + static React SPA) |
| `.venv/bin/uvicorn --app-dir backend main:app --port 8000 --reload` | Start backend with live reload for development |
| `cd frontend && npm run dev` | Start Vite dev server on `:5173` (proxied `/api` → `:8000`) |
| `cd frontend && npm run build` | Type-check (`tsc -b`) and build production bundle to `frontend/dist` |
| `cd frontend && npm run preview` | Preview built frontend bundle standalone (without FastAPI API) |

---

## Testing & Verification

No formal `pytest` or Jest suite is configured yet; use these quick smoke checks after editing data, backend, or frontend code:

```bash
# 1. Verify dataset rebuild succeeds and inspect row/date bounds
.venv/bin/python backend/build_dataset.py

# 2. Backend analytics & query engine smoke check
.venv/bin/python -c "
import sys; sys.path.insert(0, 'backend')
import analytics as an, pair_analytics as pa
from query_engine import answer_question
s = an.compute_summary(crude_basis='inr')
assert s['date_range']['trading_days'] == 2492
print('Summary OK:', s['date_range'])
print('ML OOS AUC:', an.compute_regime_model()['metrics_oos']['roc_auc'])
print('NL Query OK:', answer_question('What was the 60-day correlation between crude in INR and Nifty 500 in March 2022?')['metrics'])
"

# 3. Frontend TypeScript check + production build
cd frontend && npm run build && cd ..

# 4. Live API health check (while uvicorn is running on :8000)
curl -s http://127.0.0.1:8000/api/health
```

---

## Deployment

### Docker (Recommended)

No `Dockerfile` is checked in yet. A minimal single-stage/multi-stage container works cleanly because all compiled data lives inside the repository:

```dockerfile
FROM node:22-slim AS web
WORKDIR /app/frontend
COPY frontend/package*.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

FROM python:3.12-slim
WORKDIR /app
COPY backend/requirements.txt backend/requirements.txt
RUN pip install --no-cache-dir -r backend/requirements.txt
COPY backend/ backend/
COPY data/ data/
COPY --from=web /app/frontend/dist frontend/dist
EXPOSE 8000
CMD ["uvicorn", "--app-dir", "backend", "main:app", "--host", "0.0.0.0", "--port", "8000"]
```

```bash
docker build -t crude-rupee-nifty .
docker run -p 8000:8000 -e GEMINI_API_KEY="$GEMINI_API_KEY" crude-rupee-nifty
```

### Manual / VPS Deployment

1. Pull the repo, create `.venv`, install `backend/requirements.txt`.
2. Run `.venv/bin/python backend/build_dataset.py` (if raw CSVs changed).
3. Run `cd frontend && npm ci && npm run build`.
4. Set `GEMINI_API_KEY` in the process environment or `.env` (optional).
5. Run `.venv/bin/uvicorn --app-dir backend main:app --host 0.0.0.0 --port 8000` behind a reverse proxy (Nginx/Caddy) with TLS.

---

## Troubleshooting

| Issue | Likely Cause | Fix |
| --- | --- | --- |
| `Address already in use` on port `8000` | Another `uvicorn` process is running | Run on another port (`--port 8001`) or stop the existing process |
| Blank page at `http://127.0.0.1:8000` | `frontend/dist/` not built yet | Run `cd frontend && npm run build` and restart `uvicorn` |
| `InlineAiBox` shows *"Verified CSV fallback"* | `GEMINI_API_KEY` unset or Gemini request failed | Add `GEMINI_API_KEY=...` to `.env` or environment; check network/quota |
| `Google Search grounding skipped (ClientError)` | Free-tier / restricted Gemini key hit `429` on web search tool | Expected graceful fallback — answer still generates from verified CSV stats + tagged events |
| `File missing; run build_dataset.py` on `/api/download/*` | `data/compiled/` files missing | Run `.venv/bin/python backend/build_dataset.py` from the project root |
| `AssertionError: Unexpected header` in `build_dataset.py` | Raw NSE or FRED CSV columns changed | Verify NSE headers match `Index Name,Date,Open,High,Low,Close` and FRED matches `observation_date,<SERIES>` |
| Frontend `/api/*` fails in dev mode | Vite running without backend | Start FastAPI on `:8000` alongside `npm run dev` on `:5173` |

---

## Deliverables & Supporting Docs

- **One-Page Insight Brief:** [`docs/INSIGHT_BRIEF.md`](docs/INSIGHT_BRIEF.md)
- **AI Usage & Verification Note:** [`docs/AI_USAGE_NOTE.md`](docs/AI_USAGE_NOTE.md)
- **10-Minute Presentation Outline:** [`docs/PRESENTATION_OUTLINE.md`](docs/PRESENTATION_OUTLINE.md)
- **Compiled Datasets:** `data/compiled/market_daily.csv`, `data/compiled/market_analysis_dataset.xlsx`, `data/compiled/data_dictionary.csv`, `data/compiled/cleaning_log.json`
- **Raw Assignment Brief:** [`Assignment 1.pdf`](Assignment%201.pdf)
