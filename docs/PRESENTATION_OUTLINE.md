# 10-Minute Presentation Outline

1. **0:00–1:00 · Decision Context & Headline**  
   Start directly on the dashboard's headline: USD/INR (`r = −0.32` daily, `−0.52` monthly) is a far steadier equity stress signal than Brent crude, which actually averages *positive* over 2016–2026 but flips negative in supply shocks.
2. **1:00–2:15 · Data Hygiene & Alignment**  
   Show Data Notes: 2,492 common trading days (Apr 2016 – Dec 2026), NSE PRI vs TRI rationale, FRED `DCOILBRENTEU` + `DEXINUS`, strict inner join (155 NSE / 128 FRED holiday drops), deduplicated `23 Dec 2024`, derived `brent_inr`.
3. **2:15–3:30 · The Spurious Level Trap & Frequencies**  
   Toggle the Heatmap's **Levels** button (`+0.74` raw levels vs `+0.05` daily returns), then step through Daily → Weekly → Monthly → Annual to show USD/INR strengthening monotonically (`−0.32 → −0.40 → −0.52 → −0.73`).
4. **3:30–5:00 · 10-Year Rolling Correlation & Anomalies**  
   Walk the 60d/180d chart: Mar 2020 demand collapse (`+0.60`), Mar 2022 Ukraine supply shock (`−0.26`), and the 2026 oil-FX double stress (`−0.51` trough Jul 2026, Brent peak `$138/bbl`, INR `96.82`). Click 2–3 event pills to show verified moves.
5. **5:00–6:15 · Lead-Lag & Causality Check**  
   Show bar chart at lags −5 to +20 + Granger table. Emphasize timezone lag (`Fed H.10 12:00 ET` vs `NSE 15:30 IST`) so committee members don't mistake async clocks for free arbitrage.
6. **6:15–7:30 · Regimes, Betas & Nifty 50 vs 500**  
   Highlight Rising vs Falling Crude flip (`−0.19` vs `+0.10` weekly), High-Vol FX intensification (`−0.45` vs `−0.31`), and Brent USD vs INR nuance.
7. **7:30–8:45 · AI Analyst & Honest ML Validation**  
   Run one live question in **Ask the dataset**, then walk through the out-of-sample stress model (`ROC-AUC = 0.502` on 2023–2026) and why negative findings matter.
8. **8:45–10:00 · Recommendation & Q&A**  
   Summarize the three IC takeaways (monitor FX first, hedge supply shocks not demand rallies, avoid short-lag timing) and leave 1 minute for methodology questions.
