# AI Usage Note & Verification Methodology

## Where AI Was Used (Value-Add, Not Decoration)
1. **Interactive "Ask the Dataset" Analytical Engine (`backend/query_engine.py`):**
   - Translates plain-English investment committee questions (e.g., *"What was the 60-day correlation between crude and Nifty 500 in March 2022?"*, *"Does USD/INR lead Nifty 50?"*) into structured Pandas computations.
   - **Why deterministic execution first:** LLMs frequently hallucinate decimal correlations or cite wrong date slices. Executing parsed queries directly against `market_daily.csv` guarantees **100% reproducible, audited numbers** with sample size (`n`), date window, and method shown on every answer.
2. **Automated Anomaly Detection & Macro-Event Cross-Check (`backend/analytics.py`):**
   - Flags statistical breaks in rolling correlation (`|z-score| ≥ 2.0`, clustered at 30-day minimum spacing) and pins key macro events onto the 10-year timeline.
   - Every event card programmatically computes actual `Brent`, `USD/INR`, and `Nifty 50` price moves over the surrounding window so narrative labels cannot contradict the underlying series.
3. **Out-of-Sample Stress-Regime ML Classifier (`compute_regime_model`):**
   - Logistic Regression (standardized features, balanced class weights) trained strictly on **2016–2022** lagged crude & FX features to predict next-5-day Nifty stress (`return ≤ −1.5%` or `annualized vol ≥ 20%`).
   - Evaluated strictly out-of-sample on **2023–2026** (`n = 921` unseen days). Result: **ROC-AUC = 0.502** (near coin flip; always-calm baseline accuracy `78.7%` vs model `66.7%`).
   - **Why this matters:** Reporting a weak out-of-sample score honestly prevents overfitting traps and directly supports the committee recommendation *not* to use crude/FX lags as a mechanical timing signal.

## Verification Steps Taken
- Raw data ingestion asserts identical headers, strictly positive prices, zero NaNs after inner join, and exact deduplication (`23 Dec 2024` removed from both Nifty 50 & Nifty 500 with 0 value conflicts).
- Brent Spot (`DCOILBRENTEU`) verified strictly positive across April 2020 (avoiding WTI futures' negative-price log-return failure).
- Every event move in the 2026 shock (Brent `$61.08 → $138.21` peak on Apr 7, 2026; USD/INR `96.82` peak on May 20, 2026; Nifty 50 low `22,231.80` on Oct 8, 2026) was verified directly from `market_daily.csv` rather than relying on memory or invented headlines.
- All backend metrics checked via automated smoke tests; frontend build and API responses verified end-to-end.
