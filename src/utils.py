"""Shared I/O, schema extraction, JSON sanitization, and formatting utilities for KisanMitra."""

from __future__ import annotations

import json
import math
from pathlib import Path
from typing import Any, Iterable

import numpy as np
import pandas as pd


class _KisanJSONEncoder(json.JSONEncoder):
    """JSON encoder supporting NumPy scalars/arrays and pathlib.Path."""

    def default(self, obj: Any) -> Any:
        if isinstance(obj, (np.integer,)):
            return int(obj)
        if isinstance(obj, (np.floating,)):
            val = float(obj)
            return None if (np.isnan(val) or np.isinf(val)) else val
        if isinstance(obj, np.bool_):
            return bool(obj)
        if isinstance(obj, np.ndarray):
            return obj.tolist()
        if isinstance(obj, Path):
            return str(obj)
        return super().default(obj)


def sanitize_for_json(obj: Any) -> Any:
    """Recursively convert NumPy types, Paths, and NaN/Inf floats into strict JSON-safe Python objects."""
    if obj is None or isinstance(obj, (str, bool, int)):
        return obj
    if isinstance(obj, float):
        return None if (math.isnan(obj) or math.isinf(obj)) else obj
    if isinstance(obj, np.bool_):
        return bool(obj)
    if isinstance(obj, np.integer):
        return int(obj)
    if isinstance(obj, np.floating):
        val = float(obj)
        return None if (math.isnan(val) or math.isinf(val)) else val
    if isinstance(obj, np.ndarray):
        return [sanitize_for_json(v) for v in obj.tolist()]
    if isinstance(obj, Path):
        return str(obj)
    if isinstance(obj, dict):
        return {str(k): sanitize_for_json(v) for k, v in obj.items()}
    if isinstance(obj, (list, tuple, set)):
        return [sanitize_for_json(v) for v in obj]
    return obj


def save_json(data: Any, path: str | Path, indent: int = 2) -> Path:
    """Save a Python structure as UTF-8 JSON."""
    out = Path(path)
    out.parent.mkdir(parents=True, exist_ok=True)
    with out.open("w", encoding="utf-8") as fh:
        json.dump(data, fh, cls=_KisanJSONEncoder, indent=indent, ensure_ascii=False)
    return out


def load_json(path: str | Path) -> Any:
    """Load a UTF-8 JSON file."""
    p = Path(path)
    with p.open("r", encoding="utf-8") as fh:
        return json.load(fh)


def _looks_like_text_csv(path: Path) -> bool:
    """Detect CSV/TSV text bytes even when a file carries a misleading `.xls` extension."""
    try:
        with path.open("rb") as fh:
            head = fh.read(512)
        if not head:
            return False
        if head.startswith(b"\xd0\xcf\x11\xe0") or head.startswith(b"PK\x03\x04"):
            return False
        text_sample = head.decode("utf-8", errors="strict")
        return ("," in text_sample) and ("\n" in text_sample or "\r" in text_sample)
    except Exception:
        return False


def load_tabular_file(path: str | Path, strip_strings: bool = True) -> pd.DataFrame:
    """Safely load CSV or Excel files, including CSV-content files saved as `.xls`."""
    p = Path(path)
    if not p.exists():
        raise FileNotFoundError(f"Tabular data file not found: {p}")

    suffix = p.suffix.lower()
    if suffix in {".csv", ".txt"} or _looks_like_text_csv(p):
        df = pd.read_csv(p, encoding="utf-8")
    elif suffix in {".xlsx", ".xlsm", ".xls"}:
        df = pd.read_excel(p)
    else:
        try:
            df = pd.read_csv(p, encoding="utf-8")
        except Exception:
            df = pd.read_excel(p)

    df.columns = [str(c).strip() for c in df.columns]

    if strip_strings:
        for col in df.select_dtypes(include=["object", "string"]).columns:
            df[col] = df[col].map(lambda v: v.strip() if isinstance(v, str) else v)

    return df


def extract_feature_schema(
    df: pd.DataFrame,
    numeric_cols: Iterable[str],
    categorical_cols: Iterable[str],
    target_col: str | None = None,
    extra_meta: dict[str, Any] | None = None,
) -> dict[str, Any]:
    """Extract a clean JSON-ready feature schema for validation and OOD detection."""
    numeric_cols = list(numeric_cols)
    categorical_cols = list(categorical_cols)

    numeric_schema: dict[str, dict[str, float]] = {}
    for col in numeric_cols:
        series = pd.to_numeric(df[col], errors="coerce").dropna()
        if series.empty:
            numeric_schema[col] = {
                "min": 0.0, "max": 0.0, "p05": 0.0, "p95": 0.0,
                "median": 0.0, "mean": 0.0, "std": 0.0,
            }
            continue
        numeric_schema[col] = {
            "min": round(float(series.min()), 6),
            "max": round(float(series.max()), 6),
            "p05": round(float(series.quantile(0.05)), 6),
            "p95": round(float(series.quantile(0.95)), 6),
            "median": round(float(series.median()), 6),
            "mean": round(float(series.mean()), 6),
            "std": round(float(series.std(ddof=0)), 6),
        }

    categorical_schema: dict[str, dict[str, Any]] = {}
    for col in categorical_cols:
        series = df[col].dropna().astype(str).str.strip()
        cats = sorted(series.unique().tolist())
        mode_val = str(series.mode().iloc[0]) if not series.mode().empty else ""
        categorical_schema[col] = {
            "categories": cats,
            "mode": mode_val,
            "n_unique": len(cats),
        }

    schema: dict[str, Any] = {
        "feature_order": categorical_cols + numeric_cols,
        "numeric_features": numeric_cols,
        "categorical_features": categorical_cols,
        "target_col": target_col,
        "n_rows": int(len(df)),
        "numeric_stats": numeric_schema,
        "categorical_stats": categorical_schema,
    }
    if extra_meta:
        schema["extra_meta"] = extra_meta
    return schema


def get_yield_unit(crop_name: str | None) -> str:
    """Return physical unit for India Crop Yield target (`nuts/ha` for Coconut, else `tonnes/ha`)."""
    if crop_name and str(crop_name).strip().lower() == "coconut":
        return "nuts/ha"
    return "tonnes/ha"
