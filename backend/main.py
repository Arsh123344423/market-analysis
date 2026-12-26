"""FastAPI backend serving the Crude, Rupee & Nifty Correlation Dashboard."""

from __future__ import annotations

from pathlib import Path

from fastapi import FastAPI, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

import analytics as an
import pair_analytics as pa
from query_engine import answer_question, explain_range, gemini_enabled

ROOT = Path(__file__).resolve().parent.parent
COMPILED_DIR = an.COMPILED_DIR
FRONTEND_DIST = ROOT / "frontend" / "dist"

app = FastAPI(title="Crude, Rupee & Nifty Correlation API", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


class QueryRequest(BaseModel):
    question: str


class ExplainRangeRequest(BaseModel):
    start: str
    end: str
    driver: str | None = None
    target: str | None = None
    question: str | None = None


@app.get("/api/health")
def health():
    df = an.load_daily_df()
    return {
        "status": "ok",
        "rows": int(len(df)),
        "start": df["date"].min().strftime("%Y-%m-%d"),
        "end": df["date"].max().strftime("%Y-%m-%d"),
        "ai_enabled": gemini_enabled(),
    }


@app.get("/api/summary")
def summary(
    start: str | None = None,
    end: str | None = None,
    crude_basis: an.CrudeBasis = Query("inr"),
):
    return an.compute_summary(start=start, end=end, crude_basis=crude_basis)


@app.get("/api/correlations")
def correlations(
    start: str | None = None,
    end: str | None = None,
    freq: an.Frequency = Query("daily"),
    return_type: an.ReturnType = Query("log"),
):
    return an.compute_correlations(start=start, end=end, freq=freq, return_type=return_type)


@app.get("/api/rolling")
def rolling(
    start: str | None = None,
    end: str | None = None,
    window: int = Query(60, ge=7, le=252),
    crude_basis: an.CrudeBasis = Query("inr"),
    return_type: an.ReturnType = Query("log"),
):
    return an.compute_rolling(start=start, end=end, window=window, crude_basis=crude_basis, return_type=return_type)


@app.get("/api/lead-lag")
def lead_lag(
    start: str | None = None,
    end: str | None = None,
    max_lag: int = Query(20, ge=5, le=30),
    crude_basis: an.CrudeBasis = Query("inr"),
    return_type: an.ReturnType = Query("log"),
):
    return an.compute_lead_lag(start=start, end=end, max_lag=max_lag, crude_basis=crude_basis, return_type=return_type)


@app.get("/api/regimes")
def regimes(
    start: str | None = None,
    end: str | None = None,
    freq: an.Frequency = Query("weekly"),
    crude_basis: an.CrudeBasis = Query("inr"),
    return_type: an.ReturnType = Query("log"),
):
    return an.compute_regimes(start=start, end=end, freq=freq, crude_basis=crude_basis, return_type=return_type)


@app.get("/api/regime-model")
def regime_model():
    return an.compute_regime_model()


@app.get("/api/series")
def normalized_series(
    start: str | None = None,
    end: str | None = None,
    mode: str = Query("minmax"),
):
    return pa.compute_normalized_series(start=start, end=end, mode=mode)


@app.get("/api/pair")
def pair_dashboard(
    driver: str = Query("brent_usd"),
    target: str = Query("usd_inr"),
    start: str | None = None,
    end: str | None = None,
    window: int = Query(60, ge=7, le=252),
    return_type: an.ReturnType = Query("log"),
):
    return pa.compute_pair_dashboard(
        driver=driver, target=target, start=start, end=end, window=window, return_type=return_type
    )


@app.get("/api/anomalies")
def anomalies(start: str | None = None, end: str | None = None):
    return an.compute_ranked_anomalies(start=start, end=end)


@app.get("/api/sharp-moves")
def sharp_moves(start: str | None = None, end: str | None = None):
    return pa.compute_sharp_moves(start=start, end=end)


@app.get("/api/qa-summary")
def qa_summary(start: str | None = None, end: str | None = None):
    return pa.compute_questions_answers(start=start, end=end)


@app.get("/api/data-notes")
def data_notes():
    return {
        "cleaning_log": an.load_cleaning_log(),
        "data_dictionary": an.load_data_dictionary(),
    }


@app.post("/api/query")
def query_nl(body: QueryRequest):
    return answer_question(body.question)


@app.post("/api/explain-range")
def explain_anomaly_range(body: ExplainRangeRequest):
    return explain_range(
        start=body.start,
        end=body.end,
        driver=body.driver,
        target=body.target,
        question=body.question,
    )


@app.get("/api/download/{filename}")
def download_file(filename: str):
    allowed = {
        "market_daily.csv",
        "data_dictionary.csv",
        "cleaning_log.json",
        "market_analysis_dataset.xlsx",
    }
    if filename not in allowed:
        return JSONResponse({"error": "File not found"}, status_code=404)
    path = COMPILED_DIR / filename
    if not path.exists():
        return JSONResponse({"error": "File missing; run build_dataset.py"}, status_code=404)
    return FileResponse(path, filename=filename)


# Serve built React app when present (single-server production run)
if FRONTEND_DIST.exists():
    assets_dir = FRONTEND_DIST / "assets"
    if assets_dir.exists():
        app.mount("/assets", StaticFiles(directory=assets_dir), name="assets")

    @app.get("/{full_path:path}")
    def serve_spa(full_path: str):
        candidate = FRONTEND_DIST / full_path
        if full_path and candidate.is_file():
            return FileResponse(candidate)
        return FileResponse(FRONTEND_DIST / "index.html")
else:

    @app.get("/")
    def api_root():
        return {
            "status": "ok",
            "service": "Crude, Rupee & Nifty Correlation API",
            "health": "/api/health",
            "docs": "/docs",
        }
