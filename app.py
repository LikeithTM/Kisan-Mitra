"""FastAPI backend for KisanMitra — Standalone Localhost Advisory Web App.

Loads pre-trained Member 1, Member 2, and Member 3 artifacts ONCE at startup
via KisanMitraModelHub (zero retraining) and serves both the JSON API (/api/*)
and the 100% offline HTML/CSS/JS frontend (web/).
"""

from __future__ import annotations

import io
import time
from contextlib import asynccontextmanager
from typing import Any

import matplotlib
matplotlib.use("Agg")  # Thread-safe headless backend for HTML report PNG rendering

import numpy as np
import pandas as pd
from fastapi import FastAPI, File, HTTPException, Response, UploadFile
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, ConfigDict, Field

import config
from src.advisory_engine import build_standalone_html_document, generate_advisory
from src.model_hub import KisanMitraModelHub
from src.utils import sanitize_for_json

# ---------------------------------------------------------------------------
# Curated Live-Demo Presets (showcases NORMAL, CAUTION + nuts/ha, HIGH_OOD)
# ---------------------------------------------------------------------------
PRESETS: dict[str, dict[str, Any]] = {
    "karnataka_rice": {
        "id": "karnataka_rice",
        "label": "Karnataka Rice (Representative)",
        "description": "In-distribution Kharif rice farm in Karnataka (tonnes/ha, NORMAL).",
        "inputs": {
            "Farm_ID": "PRESET_KA_RICE",
            "State": "Karnataka",
            "Crop": "Rice",
            "Season": "Kharif",
            "Crop_Year": 2016,
            "Area": 1200.0,
            "Annual_Rainfall": 1260.0,
            "Fertilizer_per_ha": 153.25,
            "Pesticide_per_ha": 0.35,
            "N": 86.0,
            "P": 46.0,
            "K": 41.0,
            "temperature": 23.8,
            "humidity": 82.0,
            "ph": 6.4,
            "rainfall": 198.0,
        },
    },
    "coconut_unit_check": {
        "id": "coconut_unit_check",
        "label": "Coconut (nuts/ha Unit Check)",
        "description": "Kerala coconut plantation verifying separate nuts/ha unit & temporal CAUTION.",
        "inputs": {
            "Farm_ID": "PRESET_KL_COCONUT",
            "State": "Kerala",
            "Crop": "Coconut",
            "Season": "Whole Year",
            "Crop_Year": 2019,
            "Area": 15000.0,
            "Annual_Rainfall": 2650.0,
            "Fertilizer_per_ha": 171.76,
            "Pesticide_per_ha": 0.37,
            "N": 22.0,
            "P": 18.0,
            "K": 30.0,
            "temperature": 27.2,
            "humidity": 94.0,
            "ph": 6.0,
            "rainfall": 175.0,
        },
    },
    "extreme_ood": {
        "id": "extreme_ood",
        "label": "Extreme OOD Stress Test",
        "description": "Unseen State/Crop/Season, extreme drought, hyper-alkaline pH, over-fertilized.",
        "inputs": {
            "Farm_ID": "PRESET_OOD_STRESS",
            "State": "Ladakh",
            "Crop": "Saffron",
            "Season": "Monsoon",
            "Crop_Year": 2025,
            "Area": 2.5,
            "Annual_Rainfall": 15.0,
            "Fertilizer_per_ha": 2000.0,
            "Pesticide_per_ha": 100.0,
            "N": 260.0,
            "P": 210.0,
            "K": 280.0,
            "temperature": 51.5,
            "humidity": 4.5,
            "ph": 11.4,
            "rainfall": 3.0,
        },
    },
}

DEFAULT_INPUTS: dict[str, Any] = dict(PRESETS["karnataka_rice"]["inputs"])

WHAT_IF_FEATURES: list[dict[str, Any]] = [
    {"key": "rainfall", "label": "Seasonal Rainfall", "unit": "mm", "group": "Soil & Climate (M2/M3)", "min": 25.0, "max": 280.0},
    {"key": "Annual_Rainfall", "label": "Annual Rainfall (State)", "unit": "mm", "group": "Cultivation (M1)", "min": 512.0, "max": 2995.0},
    {"key": "temperature", "label": "Temperature", "unit": "C", "group": "Soil & Climate (M2/M3)", "min": 14.0, "max": 37.0},
    {"key": "humidity", "label": "Humidity", "unit": "%", "group": "Soil & Climate (M2/M3)", "min": 18.0, "max": 95.0},
    {"key": "ph", "label": "Soil pH", "unit": "pH", "group": "Soil & Climate (M2/M3)", "min": 4.8, "max": 8.0},
    {"key": "N", "label": "Nitrogen (N)", "unit": "mg/kg", "group": "Soil & Climate (M2/M3)", "min": 5.0, "max": 125.0},
    {"key": "P", "label": "Phosphorus (P)", "unit": "mg/kg", "group": "Soil & Climate (M2/M3)", "min": 10.0, "max": 135.0},
    {"key": "K", "label": "Potassium (K)", "unit": "mg/kg", "group": "Soil & Climate (M2/M3)", "min": 12.0, "max": 200.0},
    {"key": "Fertilizer_per_ha", "label": "Fertilizer Rate", "unit": "kg/ha", "group": "Cultivation (M1)", "min": 95.0, "max": 200.0},
    {"key": "Pesticide_per_ha", "label": "Pesticide Rate", "unit": "kg/ha", "group": "Cultivation (M1)", "min": 0.1, "max": 0.4},
    {"key": "Area", "label": "Cultivated Area", "unit": "ha", "group": "Cultivation (M1)", "min": 50.0, "max": 500000.0},
    {"key": "Crop_Year", "label": "Crop Year", "unit": "yr", "group": "Cultivation (M1)", "min": 1998.0, "max": 2024.0},
]

# ---------------------------------------------------------------------------
# Singleton Model Hub (loaded once at startup)
# ---------------------------------------------------------------------------
_hub: KisanMitraModelHub | None = None


def get_hub() -> KisanMitraModelHub:
    global _hub
    if _hub is None:
        _hub = KisanMitraModelHub()
    return _hub


@asynccontextmanager
async def lifespan(_app: FastAPI):
    get_hub()
    yield


app = FastAPI(
    title="KisanMitra Advisory API",
    description="Integrated zero-retrain inference API combining Member 1 (Yield Regression), Member 2 (Crop Suitability Classification), and Member 3 (Farm Condition Clustering).",
    version="2.0.0",
    lifespan=lifespan,
)

# Mount offline static assets under /static and /web
app.mount("/static", StaticFiles(directory=str(config.WEB_DIR)), name="static")
app.mount("/web", StaticFiles(directory=str(config.WEB_DIR)), name="web")


# ---------------------------------------------------------------------------
# Pydantic Models
# ---------------------------------------------------------------------------
class FarmInput(BaseModel):
    model_config = ConfigDict(extra="allow")

    Farm_ID: str = Field(default="ADVISORY_FARM")
    State: str = Field(default="Karnataka")
    Crop: str = Field(default="Rice")
    Season: str = Field(default="Kharif")
    Crop_Year: float = Field(default=2016)
    Area: float = Field(default=1200.0)
    Annual_Rainfall: float = Field(default=1260.0)
    Fertilizer_per_ha: float | None = Field(default=153.25)
    Pesticide_per_ha: float | None = Field(default=0.35)
    Fertilizer: float | None = Field(default=None)
    Pesticide: float | None = Field(default=None)
    N: float = Field(default=86.0)
    P: float = Field(default=46.0)
    K: float = Field(default=41.0)
    temperature: float = Field(default=23.8)
    humidity: float = Field(default=82.0)
    ph: float = Field(default=6.4)
    rainfall: float = Field(default=198.0)
    lang: str = Field(default="en")


def _norm_lang(lang: str | None) -> str:
    return "kn" if str(lang or "en").strip().lower() == "kn" else "en"


class WhatIfRequest(BaseModel):
    inputs: FarmInput
    feature: str = Field(default="rainfall")
    n_points: int = Field(default=15, ge=5, le=40)
    min_val: float | None = Field(default=None)
    max_val: float | None = Field(default=None)


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------
def _prepare_farm_dict(payload: FarmInput) -> dict[str, Any]:
    data = payload.model_dump()
    # If per-ha rates are explicitly provided, derive totals consistently
    area = data.get("Area")
    if data.get("Fertilizer") is None and data.get("Fertilizer_per_ha") is not None and area and area > 0:
        data["Fertilizer"] = float(area) * float(data["Fertilizer_per_ha"])
    if data.get("Pesticide") is None and data.get("Pesticide_per_ha") is not None and area and area > 0:
        data["Pesticide"] = float(area) * float(data["Pesticide_per_ha"])
    return data


def _build_batch_response(df_preds: pd.DataFrame, source_name: str) -> dict[str, Any]:
    total = int(len(df_preds))
    ood_counts = df_preds["OOD_Severity"].value_counts().to_dict() if total else {}
    normal_n = int(ood_counts.get("NORMAL", 0))
    caution_n = int(ood_counts.get("CAUTION", 0))
    high_ood_n = int(ood_counts.get("HIGH_OOD", 0))

    cluster_vc = (
        df_preds["M3_Cluster_ID"].dropna().astype(int).value_counts().sort_index().to_dict()
        if total and "M3_Cluster_ID" in df_preds.columns else {}
    )
    crop_vc = (
        df_preds["M2_Recommended_Crop"].replace("", np.nan).dropna().value_counts().head(8).to_dict()
        if total and "M2_Recommended_Crop" in df_preds.columns else {}
    )

    csv_buf = io.StringIO()
    df_preds.to_csv(csv_buf, index=False, encoding="utf-8")

    return sanitize_for_json({
        "source": source_name,
        "summary": {
            "total": total,
            "normal": normal_n,
            "caution": caution_n,
            "high_ood": high_ood_n,
        },
        "distributions": {
            "ood": [
                {"label": "NORMAL", "count": normal_n},
                {"label": "CAUTION", "count": caution_n},
                {"label": "HIGH_OOD", "count": high_ood_n},
            ],
            "clusters": [{"cluster": f"C{k}", "cluster_id": int(k), "count": int(v)} for k, v in cluster_vc.items()],
            "top_crops": [{"crop": str(k).title(), "count": int(v)} for k, v in crop_vc.items()],
        },
        "rows": df_preds.to_dict(orient="records"),
        "csv_text": csv_buf.getvalue(),
    })


# ---------------------------------------------------------------------------
# Routes
# ---------------------------------------------------------------------------
@app.get("/", include_in_schema=False)
def serve_index() -> FileResponse:
    index_path = config.WEB_DIR / "index.html"
    if not index_path.exists():
        raise HTTPException(status_code=404, detail="Frontend web/index.html not found.")
    return FileResponse(index_path)


@app.get("/api/health")
def api_health() -> JSONResponse:
    hub = get_hub()
    return JSONResponse(sanitize_for_json({
        "status": "ok" if hub.all_loaded() else "degraded",
        "active_models": hub.active_count(),
        "total_models": len(hub.status),
        "zero_retrain": True,
        "models": hub.status,
    }))


@app.get("/api/bootstrap")
def api_bootstrap() -> JSONResponse:
    hub = get_hub()
    m1_cat = hub.m1_schema.get("categorical_stats", {})
    dropdowns = {
        "State": m1_cat.get("State", {}).get("categories", []),
        "Crop": m1_cat.get("Crop", {}).get("categories", []),
        "Season": m1_cat.get("Season", {}).get("categories", []),
    }

    return JSONResponse(sanitize_for_json({
        "m1_schema": {
            "numeric_stats": hub.m1_schema.get("numeric_stats", {}),
            "categorical_stats": {
                k: {"categories": v.get("categories", []), "mode": v.get("mode", "")}
                for k, v in m1_cat.items()
            },
            "numeric_features": hub.m1_schema.get("numeric_features", config.M1_NUM_FEATURES),
            "categorical_features": hub.m1_schema.get("categorical_features", config.M1_CAT_FEATURES),
        },
        "m2_schema": hub.m2_schema,
        "m3_schema": hub.m3_schema,
        "dropdowns": dropdowns,
        "defaults": DEFAULT_INPUTS,
        "presets": list(PRESETS.values()),
        "m1_metrics": hub.m1_metrics,
        "m2_metrics": hub.m2_metrics,
        "m3_metrics": hub.m3_metrics,
        "cluster_profiles": hub.get_clean_cluster_profiles(),
        "what_if_features": WHAT_IF_FEATURES,
        "dataset_attribution": config.DATASET_ATTRIBUTION,
        "dataset_audit_summary": config.DATASET_AUDIT_SUMMARY,
        "disclaimer": config.DISCLAIMER_EN,
        "disclaimer_kn": config.DISCLAIMER_KN,
    }), media_type="application/json; charset=utf-8")


@app.post("/api/predict")
def api_predict(payload: FarmInput) -> JSONResponse:
    hub = get_hub()
    t0 = time.perf_counter()
    lang = _norm_lang(payload.lang)
    inp = _prepare_farm_dict(payload)
    result = hub.predict_single(inp)
    advisory = generate_advisory(result, inp, lang=lang)
    elapsed_ms = (time.perf_counter() - t0) * 1000.0

    response = {
        "lang": lang,
        "inputs": result["validation"]["cleaned_inputs"],
        "ood_severity": result["ood_severity"],
        "ood_flags": result["ood_flags"],
        "warnings": result["warnings"],
        "imputed_fields": result["validation"]["imputed_fields"],
        "m1": result["m1"],
        "m2": result["m2"],
        "m3": result["m3"],
        "peer_comparison": result["peer_comparison"],
        "advisory": advisory,
        "latency_ms": round(elapsed_ms, 2),
        "disclaimer": config.DISCLAIMER_KN if lang == "kn" else config.DISCLAIMER_EN,
    }
    return JSONResponse(sanitize_for_json(response), media_type="application/json; charset=utf-8")


@app.post("/api/what-if")
def api_what_if(req: WhatIfRequest) -> JSONResponse:
    hub = get_hub()
    base_inp = _prepare_farm_dict(req.inputs)
    feature = req.feature.strip()
    feat_meta = next((f for f in WHAT_IF_FEATURES if f["key"] == feature), None)

    if feat_meta is None:
        raise HTTPException(status_code=400, detail=f"Unsupported sweep feature: '{feature}'.")

    lo = float(req.min_val) if req.min_val is not None else float(feat_meta["min"])
    hi = float(req.max_val) if req.max_val is not None else float(feat_meta["max"])
    if hi <= lo:
        raise HTTPException(status_code=400, detail="Sweep max_val must be greater than min_val.")

    values = np.linspace(lo, hi, req.n_points)
    points: list[dict[str, Any]] = []

    for raw_v in values:
        v = float(round(raw_v, 0)) if feature == "Crop_Year" else float(round(raw_v, 3))
        trial = dict(base_inp)
        if feature == "Fertilizer_per_ha":
            trial["Fertilizer_per_ha"] = v
            trial["Fertilizer"] = float(trial.get("Area", 1200.0)) * v
        elif feature == "Pesticide_per_ha":
            trial["Pesticide_per_ha"] = v
            trial["Pesticide"] = float(trial.get("Area", 1200.0)) * v
        elif feature == "Area":
            trial["Area"] = v
            if trial.get("Fertilizer_per_ha") is not None:
                trial["Fertilizer"] = v * float(trial["Fertilizer_per_ha"])
            if trial.get("Pesticide_per_ha") is not None:
                trial["Pesticide"] = v * float(trial["Pesticide_per_ha"])
        else:
            trial[feature] = v

        res = hub.predict_single(trial)
        m1, m2, m3 = res["m1"], res["m2"], res["m3"]
        points.append({
            "value": v,
            "predicted_yield": m1.get("predicted_yield") if m1.get("ok") else None,
            "yield_unit": m1.get("unit", "") if m1.get("ok") else "",
            "recommended_crop": m2.get("recommended_crop", "") if m2.get("ok") else "",
            "confidence": m2.get("confidence") if m2.get("ok") else None,
            "cluster_id": m3.get("cluster_id") if m3.get("ok") else None,
            "cluster_name": m3.get("cluster_name", "") if m3.get("ok") else "",
            "ood_severity": res["ood_severity"],
        })

    # Determine current value on active farm
    cur_val = base_inp.get(feature)
    if cur_val is None and feature in {"Fertilizer_per_ha", "Pesticide_per_ha"}:
        area = max(float(base_inp.get("Area", 1.0)), 1e-6)
        tot_key = "Fertilizer" if feature == "Fertilizer_per_ha" else "Pesticide"
        if base_inp.get(tot_key) is not None:
            cur_val = float(base_inp[tot_key]) / area

    yields_valid = [p["predicted_yield"] for p in points if p["predicted_yield"] is not None]
    delta_yield = round(max(yields_valid) - min(yields_valid), 3) if yields_valid else 0.0
    crop_switches = len({p["recommended_crop"] for p in points if p["recommended_crop"]}) - 1
    cluster_switches = len({p["cluster_id"] for p in points if p["cluster_id"] is not None}) - 1

    return JSONResponse(sanitize_for_json({
        "feature": feature,
        "label": feat_meta["label"],
        "unit": feat_meta["unit"],
        "yield_unit": points[0]["yield_unit"] if points else "tonnes/ha",
        "current_value": round(float(cur_val), 3) if cur_val is not None else None,
        "sweep_bounds": [lo, hi],
        "stats": {
            "min_yield": round(min(yields_valid), 3) if yields_valid else None,
            "max_yield": round(max(yields_valid), 3) if yields_valid else None,
            "yield_spread": delta_yield,
            "crop_transitions": max(0, crop_switches),
            "cluster_transitions": max(0, cluster_switches),
        },
        "points": points,
    }))


@app.get("/api/batch/default")
def api_batch_default() -> JSONResponse:
    hub = get_hub()
    if not config.UNSEEN_TEST_CSV.exists():
        raise HTTPException(status_code=404, detail="Held-out data/unseen_test_inputs.csv not found.")
    df_unseen = pd.read_csv(config.UNSEEN_TEST_CSV)
    df_preds = hub.predict_batch_dataframe(df_unseen)
    out_path = config.REPORTS_DIR / "batch_unseen_predictions.csv"
    df_preds.to_csv(out_path, index=False, encoding="utf-8")
    return JSONResponse(_build_batch_response(df_preds, "data/unseen_test_inputs.csv (26 held-out farms)"))


@app.post("/api/batch/upload")
async def api_batch_upload(file: UploadFile = File(...)) -> JSONResponse:
    hub = get_hub()
    if not file.filename or not file.filename.lower().endswith(".csv"):
        raise HTTPException(status_code=400, detail="Please upload a valid .csv file.")
    raw = await file.read()
    if not raw:
        raise HTTPException(status_code=400, detail="Uploaded CSV file is empty.")
    try:
        df_in = pd.read_csv(io.BytesIO(raw))
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Failed to parse CSV: {exc}") from exc
    if df_in.empty:
        raise HTTPException(status_code=400, detail="Uploaded CSV has zero data rows.")

    df_in.columns = [str(c).strip() for c in df_in.columns]
    # Hard limit to prevent accidental huge uploads stalling the demo server
    if len(df_in) > 500:
        raise HTTPException(status_code=400, detail="Upload limit is 500 rows for interactive evaluation.")

    df_preds = hub.predict_batch_dataframe(df_in)
    return JSONResponse(_build_batch_response(df_preds, f"Uploaded CSV: {file.filename}"))


@app.post("/api/report/html")
def api_report_html(payload: FarmInput) -> Response:
    hub = get_hub()
    lang = _norm_lang(payload.lang)
    inp = _prepare_farm_dict(payload)
    result = hub.predict_single(inp)
    advisory = generate_advisory(result, inp, lang=lang)
    html_doc = build_standalone_html_document(result, advisory, inp, lang=lang)
    return Response(
        content=html_doc,
        media_type="text/html; charset=utf-8",
        headers={"Content-Disposition": 'attachment; filename="kisanmitra_advisory_report.html"'},
    )
