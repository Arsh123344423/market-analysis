# One-Page Insight Brief: Crude, Rupee & Nifty (2016–2026)

## The Question
For an Indian equity investment committee deciding whether to hedge or rebalance exposure when crude oil or USD/INR moves sharply: **how tightly do Brent crude, USD/INR, Nifty 50, and Nifty 500 move together across horizons, is that relationship stable enough to act on, and is crude priced in rupees a better signal than crude in dollars?**

## Headline Finding
**USD/INR is a far steadier equity-stress signal than Brent crude.** Across 2,492 aligned trading days (Apr 2016 – Dec 2026), USD/INR moves inversely to Nifty 50 in **all 11 calendar years** (`r = −0.32` daily, `−0.40` weekly, `−0.52` monthly with `R² = 27.2%`, `−0.73` annual). By contrast, Brent crude averages slightly *positive* on returns (`+0.05` INR / `+0.08` USD daily; `+0.26` INR / `+0.30` USD monthly) because global demand shocks (e.g., 2020 crash and 2021 recovery) push oil and stocks in the same direction — **yet flips sharply negative during supply-shock regimes** (`r = −0.19` in rising-crude weeks; `−0.20` N50 and `−0.23` N500 in 2026).

## Evidence Summary
1. **Why returns, not price levels:** Raw price-level correlation between Brent (INR) and Nifty 50 is `+0.74`, purely from shared upward drift. On actual daily log returns, it drops to `+0.05`.
2. **Strength across frequencies (log returns):**
   - Daily (`n = 2,491`): Brent USD `+0.084`, Brent INR `+0.053`, USD/INR `−0.325` (Nifty 50).
   - Weekly (`n = 556`): Brent USD `+0.021`, Brent INR `−0.021`, USD/INR `−0.396` (Nifty 50).
   - Monthly (`n = 128`): Brent USD `+0.300`, Brent INR `+0.255`, USD/INR `−0.522` (Nifty 50).
   - Annual (`n = 10`): Brent USD `+0.145`, Brent INR `+0.018`, USD/INR `−0.734` (N50) / `−0.804` (N500).
3. **Regime instability & anomalies:** Rolling 60-day crude–Nifty 50 correlation swung from **`+0.699`** (Mar 2020 demand collapse) to **`−0.513`** (Jul 2026 supply shock). On weekly returns, rising-crude weeks show `r = −0.186` (`β = −0.089`) while falling-crude weeks show `r = +0.096` (`β = +0.048`). In high-volatility weeks, USD/INR correlation steepens from `−0.307` to `−0.447`.
4. **Lead-lag & causality:** Most co-movement is contemporaneous (`lag 0`). USD/INR shows a small `lag-1` correlation (`−0.063`, Granger `F = 16.47, p = 0.00005`), but part of that reflects the ~6-hour closing-time gap between NSE (`15:30 IST`) and Federal Reserve H.10 (`12:00 ET`). Crude Granger-causes Nifty at `lag 5` (`p = 0.005`), with cross-correlations under `0.08` — too small for mechanical trading.
5. **Nifty 50 vs Nifty 500:** Nearly identical over the full 10.7-year sample (weekly FX beta `−1.29` vs `−1.28`), with a slight divergence during acute supply stress (2026 daily Brent INR correlation: `−0.228` Nifty 500 vs `−0.197` Nifty 50).
6. **INR-priced vs USD-priced crude:** Multiplying `Brent × USD/INR` *lowers* average correlation (`+0.300 → +0.255` monthly) because FX weakens when stocks sell off. Paradoxically, **that makes Brent (INR) the sharper warning gauge during supply shocks** (2026: `−0.197` INR vs `−0.166` USD on Nifty 50; `−0.228` on Nifty 500).

## Recommendation for the Investment Committee
1. **Track USD/INR first** as the primary macro stress indicator; it is consistent across every regime and year.
2. **Do not auto-hedge every oil rally.** Separate *demand* rallies (often equity-supportive) from *supply* shocks where Brent (INR) surges alongside rupee depreciation (as in 2022 and 2026).
3. **Avoid short-horizon market timing from crude/FX lags.** An out-of-sample stress classifier trained on 2016–2022 achieved **ROC-AUC = 0.502** on 2023–2026 — confirming lagged oil and FX moves cannot reliably time next-week equity drawdowns.

## Limits & Known Biases
- **Price Return Index (PRI):** NSE historical archive provides PRI without reinvested dividends (~1.2–1.5%/yr drift; minimal effect on daily/weekly correlations).
- **Calendar & timezone alignment:** Strict inner join dropped 155 NSE days (US/UK holidays) and 128 FRED days (India holidays) to prevent artificial zero-return forward-fills. Async closing clocks create apparent 1-day FX spillover.
- **Correlation ≠ causation:** Both USD/INR and Nifty respond jointly to global risk appetite, US yields, and FII flows.
- **Annual sample size:** `n = 10` full annual periods is descriptive only; rely on daily/weekly/monthly tests for statistical inference.
