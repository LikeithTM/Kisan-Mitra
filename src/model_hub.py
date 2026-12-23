"""Fault-tolerant Model Hub for Member 4 (KisanMitra, English-Only).

Loads Members 1, 2, and 3 saved sklearn pipelines and metadata JSONs
WITHOUT ever retraining them. Validates incoming farm records, checks
Out-of-Distribution (OOD) / domain-impossibility conditions across three
calibrated tiers (NORMAL, CAUTION, HIGH_OOD), separates Coconut (`nuts/ha`)
from all other crops (`tonnes/ha`), and supports both raw total Fertilizer/
Pesticide inputs and per-hectare rate inputs (`Fertilizer_per_ha`, `Pesticide_per_ha`).
"""

from __future__ import annotations

import math
from pathlib import Path
from typing import Any

import joblib
import numpy as np
import pandas as pd

import config
from src.utils import get_yield_unit, load_json


def _safe_float(val: Any) -> float | None:
    if val is None:
        return None
    if isinstance(val, str):
        s = val.strip()
        if s == "" or s.lower() in {"nan", "none", "null", "na", "n/a"}:
            return None
        try:
            f = float(s)
        except ValueError:
            return None
    else:
        try:
            f = float(val)
        except (TypeError, ValueError):
            return None
    if math.isnan(f) or math.isinf(f):
        return None
    return f


def _safe_str(val: Any) -> str:
    if val is None:
        return ""
    if isinstance(val, float) and math.isnan(val):
        return ""
    return str(val).strip()


class KisanMitraModelHub:
    """Loads pre-trained M1, M2, and M3 artifacts for unified advisory inference."""

    def __init__(self, artifacts_dir: str | Path | None = None) -> None:
        self.artifacts_dir = Path(artifacts_dir) if artifacts_dir else config.ARTIFACTS_DIR

        self.m1_pipeline = None
        self.m1_schema: dict[str, Any] = {}
        self.m1_metrics: dict[str, Any] = {}

        self.m2_pipeline = None
        self.m2_schema: dict[str, Any] = {}
        self.m2_metrics: dict[str, Any] = {}

        self.m3_pipeline = None
        self.m3_schema: dict[str, Any] = {}
        self.m3_profiles: dict[str, Any] = {}
        self.m3_metrics: dict[str, Any] = {}

        self.status: dict[str, dict[str, Any]] = {
            "m1": {"loaded": False, "error": None, "name": "Crop Yield Regression"},
            "m2": {"loaded": False, "error": None, "name": "Crop Suitability Classification"},
            "m3": {"loaded": False, "error": None, "name": "Farm Growing-Condition Clustering"},
        }

        self._load_all()

    def _load_all(self) -> None:
        # Member 1
        try:
            self.m1_pipeline = joblib.load(self.artifacts_dir / "m1_yield_pipeline.joblib")
            self.m1_schema = load_json(self.artifacts_dir / "m1_schema.json")
            self.m1_metrics = load_json(self.artifacts_dir / "m1_metrics.json")
            self.status["m1"]["loaded"] = True
        except Exception as exc:
            self.status["m1"]["error"] = str(exc)

        # Member 2
        try:
            self.m2_pipeline = joblib.load(self.artifacts_dir / "m2_classifier_pipeline.joblib")
            self.m2_schema = load_json(self.artifacts_dir / "m2_schema.json")
            self.m2_metrics = load_json(self.artifacts_dir / "m2_metrics.json")
            self.status["m2"]["loaded"] = True
        except Exception as exc:
            self.status["m2"]["error"] = str(exc)

        # Member 3
        try:
            self.m3_pipeline = joblib.load(self.artifacts_dir / "m3_cluster_pipeline.joblib")
            self.m3_schema = load_json(self.artifacts_dir / "m3_schema.json")
            self.m3_profiles = load_json(self.artifacts_dir / "m3_cluster_profiles.json")
            self.m3_metrics = load_json(self.artifacts_dir / "m3_metrics.json")
            self.status["m3"]["loaded"] = True
        except Exception as exc:
            self.status["m3"]["error"] = str(exc)

    def all_loaded(self) -> bool:
        return all(info["loaded"] for info in self.status.values())

    def active_count(self) -> int:
        return sum(1 for info in self.status.values() if info["loaded"])

    def _get_num_stat(self, schema: dict[str, Any], col: str) -> dict[str, float]:
        return schema.get("numeric_stats", {}).get(col, {})

    def _get_cat_stat(self, schema: dict[str, Any], col: str) -> dict[str, Any]:
        return schema.get("categorical_stats", {}).get(col, {})

    def _lookup_crop_median(self, crop: str, state: str | None = None) -> tuple[float | None, str]:
        extra = self.m1_schema.get("extra_meta", {})
        state_crop_medians = extra.get("state_crop_medians", {})
        crop_medians = extra.get("crop_medians", {})
        if state and crop:
            key = f"{state}|||{crop}"
            if key in state_crop_medians:
                return float(state_crop_medians[key]), f"{state} median for {crop}"
        if crop in crop_medians:
            return float(crop_medians[crop]), f"All-India median for {crop}"
        return None, "Not available"

    def get_clean_cluster_profiles(self) -> dict[str, dict[str, Any]]:
        """Return English-only cluster profiles (never modifies the saved JSON artifact)."""
        raw_clusters = self.m3_profiles.get("clusters", {})
        cleaned_profiles: dict[str, dict[str, Any]] = {}
        for cid, prof in raw_clusters.items():
            cleaned_profiles[str(cid)] = {
                "cluster_id": int(prof.get("cluster_id", cid)),
                "name": str(prof.get("name", f"Cluster {cid}")),
                "description": str(prof.get("description", "")),
                "size": prof.get("size"),
                "share_pct": prof.get("share_pct"),
                "centroid": dict(prof.get("centroid", {})),
                "dominant_crops": list(prof.get("dominant_crops", [])),
                "mapped_yield_crops_tonnes": list(prof.get("mapped_yield_crops_tonnes", [])),
                "peer_avg_yield_tonnes_ha": prof.get("peer_avg_yield_tonnes_ha"),
                "peer_median_yield_tonnes_ha": prof.get("peer_median_yield_tonnes_ha"),
                "coconut_note": prof.get("coconut_note"),
            }
        return cleaned_profiles

    def validate_and_check_ood(self, inputs: dict[str, Any]) -> dict[str, Any]:
        """Validate farm inputs, impute missing fields safely, and assign OOD severity tier."""
        ood_flags: list[str] = []
        warnings: list[str] = []
        imputed_fields: list[str] = []
        cleaned: dict[str, Any] = {}

        # Pre-resolve per-hectare Fertilizer/Pesticide inputs when supplied by the UI
        working = dict(inputs)
        area_raw = _safe_float(working.get("Area"))
        fert_per_ha_raw = _safe_float(working.get("Fertilizer_per_ha"))
        pest_per_ha_raw = _safe_float(working.get("Pesticide_per_ha"))
        fert_raw = _safe_float(working.get("Fertilizer"))
        pest_raw = _safe_float(working.get("Pesticide"))

        if fert_per_ha_raw is not None and area_raw is not None and area_raw > 0:
            if fert_raw is None or "Fertilizer" not in inputs or inputs.get("Fertilizer") is None:
                working["Fertilizer"] = float(area_raw * fert_per_ha_raw)
        if pest_per_ha_raw is not None and area_raw is not None and area_raw > 0:
            if pest_raw is None or "Pesticide" not in inputs or inputs.get("Pesticide") is None:
                working["Pesticide"] = float(area_raw * pest_per_ha_raw)

        # --- Categorical fields for M1 ---
        for col in config.M1_CAT_FEATURES:
            raw_val = _safe_str(working.get(col))
            stat = self._get_cat_stat(self.m1_schema, col)
            categories = stat.get("categories", [])
            mode_val = stat.get("mode", "")

            if not raw_val:
                cleaned[col] = mode_val
                imputed_fields.append(col)
                warnings.append(f"Missing `{col}`; defaulted to mode '{mode_val}'.")
            else:
                cleaned[col] = raw_val
                if categories and raw_val not in categories:
                    ood_flags.append(
                        f"Unseen category `{col}='{raw_val}'` (not in M1 training set; "
                        f"OneHotEncoder will encode as unknown)."
                    )

        # --- Numeric fields for M1 ---
        for col in config.M1_NUM_FEATURES:
            val = _safe_float(working.get(col))
            stat = self._get_num_stat(self.m1_schema, col)
            median = float(stat.get("median", 0.0))

            if val is None:
                cleaned[col] = median
                imputed_fields.append(col)
                warnings.append(f"Missing/invalid `{col}`; imputed with training median {median:.2f}.")
                continue

            cleaned[col] = val
            # Domain impossibility checks
            if col == "Area" and val <= 0:
                ood_flags.append(f"Domain violation: `Area`={val} must be > 0 ha.")
            if col in {"Annual_Rainfall", "Fertilizer", "Pesticide"} and val < 0:
                ood_flags.append(f"Domain violation: `{col}`={val} cannot be negative.")
            if col == "Crop_Year" and (val < 1950 or val > 2035):
                ood_flags.append(f"Domain violation: `Crop_Year`={val} is outside plausible range [1950, 2035].")

            # Empirical range checks (calibrated temporal CAUTION for 1990-2030)
            if stat:
                smin, smax = stat["min"], stat["max"]
                p05, p95 = stat["p05"], stat["p95"]
                if col == "Crop_Year" and 1990 <= val <= 2030:
                    if val > smax:
                        warnings.append(
                            f"Temporal forecast: `Crop_Year`={int(round(val))} is after training cutoff {int(round(smax))}."
                        )
                    elif val < smin:
                        warnings.append(
                            f"Historical year: `Crop_Year`={int(round(val))} precedes training start {int(round(smin))}."
                        )
                elif val < smin or val > smax:
                    ood_flags.append(
                        f"M1 OOD `{col}`={val:.2f} outside training range [{smin:.2f}, {smax:.2f}]."
                    )
                elif val < p05 or val > p95:
                    warnings.append(
                        f"M1 tail value `{col}`={val:.2f} outside typical p05-p95 [{p05:.2f}, {p95:.2f}]."
                    )

        # Store derived per-hectare rates & flag extreme Fertilizer/Area ratios
        if cleaned.get("Area", 0) and cleaned["Area"] > 0:
            fert_rate = cleaned["Fertilizer"] / cleaned["Area"]
            pest_rate = cleaned["Pesticide"] / cleaned["Area"]
            cleaned["Fertilizer_per_ha"] = round(float(fert_rate), 2)
            cleaned["Pesticide_per_ha"] = round(float(pest_rate), 3)
            if fert_rate > 1000:
                ood_flags.append(
                    f"Extreme input rate: Fertilizer/Area={fert_rate:.1f} kg/ha exceeds agronomic ceiling (1,000 kg/ha)."
                )
            elif fert_rate > 400:
                warnings.append(
                    f"High Fertilizer/Area ratio ({fert_rate:.1f} kg/ha) above historical range (~95-194 kg/ha)."
                )
            if pest_rate > 25:
                ood_flags.append(
                    f"Extreme input rate: Pesticide/Area={pest_rate:.2f} kg/ha exceeds agronomic ceiling (25 kg/ha)."
                )
        else:
            cleaned["Fertilizer_per_ha"] = None
            cleaned["Pesticide_per_ha"] = None

        # --- Numeric fields for M2 / M3 (soil & climate) ---
        for col in config.M2_FEATURES:
            val = _safe_float(working.get(col))
            stat = self._get_num_stat(self.m2_schema or self.m3_schema, col)
            median = float(stat.get("median", 0.0))

            if val is None:
                cleaned[col] = median
                imputed_fields.append(col)
                warnings.append(f"Missing/invalid `{col}`; imputed with training median {median:.2f}.")
                continue

            cleaned[col] = val
            # Domain impossibility checks
            if col == "ph" and (val < 0 or val > 14):
                ood_flags.append(f"Domain violation: `ph`={val:.2f} outside valid [0, 14] scale.")
            elif col == "ph" and (val < 3.0 or val > 10.5):
                ood_flags.append(f"Extreme soil pH={val:.2f} outside agronomic viability [3.0, 10.5].")
            if col == "humidity" and (val < 0 or val > 100):
                ood_flags.append(f"Domain violation: `humidity`={val:.1f}% outside valid [0, 100]%.")
            if col in {"N", "P", "K", "rainfall"} and val < 0:
                ood_flags.append(f"Domain violation: `{col}`={val:.2f} cannot be negative.")
            if col == "temperature" and (val < 0 or val > 50):
                ood_flags.append(f"Extreme temperature={val:.1f} C outside normal Indian crop range [0, 50] C.")

            # Empirical range checks
            if stat:
                smin, smax = stat["min"], stat["max"]
                p05, p95 = stat["p05"], stat["p95"]
                if val < smin or val > smax:
                    ood_flags.append(
                        f"M2/M3 OOD `{col}`={val:.2f} outside training range [{smin:.2f}, {smax:.2f}]."
                    )
                elif val < p05 or val > p95:
                    warnings.append(
                        f"M2/M3 tail value `{col}`={val:.2f} outside typical p05-p95 [{p05:.2f}, {p95:.2f}]."
                    )

        if ood_flags:
            severity = "HIGH_OOD"
        elif warnings:
            severity = "CAUTION"
        else:
            severity = "NORMAL"

        df_m1 = pd.DataFrame([{c: cleaned[c] for c in config.M1_FEATURES}])
        df_m2 = pd.DataFrame([{c: cleaned[c] for c in config.M2_FEATURES}])
        df_m3 = pd.DataFrame([{c: cleaned[c] for c in config.M3_FEATURES}])

        return {
            "cleaned_inputs": cleaned,
            "ood_severity": severity,
            "ood_flags": ood_flags,
            "warnings": warnings,
            "imputed_fields": imputed_fields,
            "df_m1": df_m1,
            "df_m2": df_m2,
            "df_m3": df_m3,
        }

    def predict_single(self, inputs: dict[str, Any]) -> dict[str, Any]:
        """Run unified M1 + M2 + M3 inference for a single farm input dictionary."""
        val_out = self.validate_and_check_ood(inputs)
        cleaned = val_out["cleaned_inputs"]
        df_m1 = val_out["df_m1"]
        df_m2 = val_out["df_m2"]
        df_m3 = val_out["df_m3"]

        # --- Member 1: Yield Prediction ---
        m1_res: dict[str, Any] = {"ok": False, "error": None}
        if self.status["m1"]["loaded"] and self.m1_pipeline is not None:
            try:
                raw_pred = float(np.asarray(self.m1_pipeline.predict(df_m1)).ravel()[0])
                pred_yield = max(0.0, raw_pred)
                crop_name = str(cleaned["Crop"])
                state_name = str(cleaned["State"])
                unit = get_yield_unit(crop_name)
                peer_med, peer_label = self._lookup_crop_median(crop_name, state_name)

                # Unit-consistent error band derived from held-out RMSLE in log1p space
                rmsle = float(self.m1_metrics.get("test_metrics", {}).get("rmsle", 0.28))
                log_p = math.log1p(pred_yield)
                low_est = max(0.0, math.expm1(max(0.0, log_p - rmsle)))
                high_est = math.expm1(log_p + rmsle)

                m1_res = {
                    "ok": True,
                    "error": None,
                    "crop": crop_name,
                    "state": state_name,
                    "season": str(cleaned["Season"]),
                    "predicted_yield": round(pred_yield, 3),
                    "expected_range": [round(low_est, 3), round(high_est, 3)],
                    "rmsle": round(rmsle, 4),
                    "unit": unit,
                    "crop_peer_median": round(peer_med, 3) if peer_med is not None else None,
                    "peer_benchmark_label": peer_label,
                    "is_coconut_nuts_per_ha": (unit == "nuts/ha"),
                    "model_name": self.m1_metrics.get("selected_model", "Unknown"),
                }
            except Exception as exc:
                m1_res = {"ok": False, "error": str(exc)}
        else:
            m1_res["error"] = self.status["m1"]["error"] or "M1 artifact not loaded"

        # --- Member 2: Crop Suitability Classification ---
        m2_res: dict[str, Any] = {"ok": False, "error": None}
        if self.status["m2"]["loaded"] and self.m2_pipeline is not None:
            try:
                probs = np.asarray(self.m2_pipeline.predict_proba(df_m2))[0]
                classes = list(self.m2_pipeline.classes_)
                order = np.argsort(probs)[::-1]
                top_5 = [
                    {"crop": str(classes[i]), "prob": round(float(probs[i]), 4)}
                    for i in order[:5]
                ]
                top_3 = top_5[:3]
                rec_crop = top_5[0]["crop"]
                conf = top_5[0]["prob"]

                planned_crop = str(cleaned["Crop"]).strip().lower()
                mapped_rec = config.CROP_REC_TO_YIELD_MAP.get(rec_crop.lower(), rec_crop).lower()
                planned_match = (planned_crop == mapped_rec) or (planned_crop == rec_crop.lower())
                planned_in_top3 = any(
                    config.CROP_REC_TO_YIELD_MAP.get(t["crop"].lower(), t["crop"]).lower() == planned_crop
                    or t["crop"].lower() == planned_crop
                    for t in top_3
                )

                m2_res = {
                    "ok": True,
                    "error": None,
                    "recommended_crop": rec_crop,
                    "recommended_crop_yield_name": config.CROP_REC_TO_YIELD_MAP.get(rec_crop.lower()),
                    "confidence": conf,
                    "top_3": top_3,
                    "top_5": top_5,
                    "planned_crop": str(cleaned["Crop"]),
                    "planned_crop_match": planned_match,
                    "planned_in_top3": planned_in_top3,
                    "model_name": self.m2_metrics.get("selected_model", "Unknown"),
                }
            except Exception as exc:
                m2_res = {"ok": False, "error": str(exc)}
        else:
            m2_res["error"] = self.status["m2"]["error"] or "M2 artifact not loaded"

        # --- Member 3: Agro-Climatic Farm Clustering ---
        m3_res: dict[str, Any] = {"ok": False, "error": None}
        if self.status["m3"]["loaded"] and self.m3_pipeline is not None:
            try:
                cid = int(np.asarray(self.m3_pipeline.predict(df_m3)).ravel()[0])
                scaler_pipe = self.m3_pipeline[:-1]
                km = self.m3_pipeline.named_steps.get("kmeans", self.m3_pipeline[-1])
                x_scaled = scaler_pipe.transform(df_m3)[0]
                centroid_scaled = km.cluster_centers_[cid]
                dist_scaled = float(np.linalg.norm(x_scaled - centroid_scaled))

                p95_dist = float(self.m3_metrics.get("centroid_distance_p95", 3.5))
                if dist_scaled > max(p95_dist * 1.4, 4.5):
                    val_out["ood_flags"].append(
                        f"M3 distance to nearest cluster centroid is {dist_scaled:.2f} (extreme vs p95={p95_dist:.2f})."
                    )
                    val_out["ood_severity"] = "HIGH_OOD"

                clusters_map = self.get_clean_cluster_profiles()
                profile = clusters_map.get(str(cid), {})
                m3_res = {
                    "ok": True,
                    "error": None,
                    "cluster_id": cid,
                    "cluster_name": profile.get("name", f"Cluster {cid}"),
                    "description": profile.get("description", ""),
                    "centroid": profile.get("centroid", {}),
                    "dominant_crops": profile.get("dominant_crops", []),
                    "size": profile.get("size"),
                    "share_pct": profile.get("share_pct"),
                    "peer_avg_yield_tonnes_ha": profile.get("peer_avg_yield_tonnes_ha"),
                    "peer_median_yield_tonnes_ha": profile.get("peer_median_yield_tonnes_ha"),
                    "coconut_note": profile.get("coconut_note"),
                    "distance_to_centroid": round(dist_scaled, 3),
                    "p95_distance": round(p95_dist, 3),
                    "model_name": self.m3_metrics.get("selected_model", "KMeans"),
                }
            except Exception as exc:
                m3_res = {"ok": False, "error": str(exc)}
        else:
            m3_res["error"] = self.status["m3"]["error"] or "M3 artifact not loaded"

        # Build explicit farm vs cluster peer percentage ratios for frontend charts
        peer_comparison: list[dict[str, Any]] = []
        if m3_res.get("ok") and m3_res.get("centroid"):
            centroid = m3_res["centroid"]
            meta_labels = {
                "N": ("Nitrogen (N)", "mg/kg"),
                "P": ("Phosphorus (P)", "mg/kg"),
                "K": ("Potassium (K)", "mg/kg"),
                "temperature": ("Temperature", "C"),
                "humidity": ("Humidity", "%"),
                "ph": ("Soil pH", "pH"),
                "rainfall": ("Seasonal Rain", "mm"),
            }
            for f in config.M3_FEATURES:
                cval = float(centroid.get(f, 0.0))
                uval = float(cleaned.get(f, 0.0))
                ratio_pct = (uval / cval * 100.0) if abs(cval) > 1e-6 else 100.0
                lbl, unit_f = meta_labels.get(f, (f, ""))
                peer_comparison.append({
                    "feature": f,
                    "label": lbl,
                    "unit": unit_f,
                    "farm_value": round(uval, 2),
                    "peer_mean": round(cval, 2),
                    "pct_of_peer": round(ratio_pct, 1),
                    "deviation_pct": round(ratio_pct - 100.0, 1),
                    "is_major_deviation": abs(ratio_pct - 100.0) >= 25.0,
                })

        return {
            "validation": {
                "ood_severity": val_out["ood_severity"],
                "ood_flags": val_out["ood_flags"],
                "warnings": val_out["warnings"],
                "imputed_fields": val_out["imputed_fields"],
                "cleaned_inputs": cleaned,
            },
            "ood_severity": val_out["ood_severity"],
            "ood_flags": val_out["ood_flags"],
            "warnings": val_out["warnings"],
            "m1": m1_res,
            "m2": m2_res,
            "m3": m3_res,
            "peer_comparison": peer_comparison,
        }

    # Backward-compatible alias
    def predict_all(self, inputs: dict[str, Any]) -> dict[str, Any]:
        return self.predict_single(inputs)

    def predict_batch_dataframe(self, df: pd.DataFrame) -> pd.DataFrame:
        """Run unified inference across all rows of a DataFrame without crashing."""
        rows: list[dict[str, Any]] = []
        for idx, rec in df.iterrows():
            inp = rec.to_dict()
            res = self.predict_single(inp)
            m1, m2, m3 = res["m1"], res["m2"], res["m3"]
            rows.append({
                "Farm_ID": inp.get("Farm_ID", f"ROW_{idx + 1}"),
                "State": inp.get("State", ""),
                "Planned_Crop": inp.get("Crop", ""),
                "Season": inp.get("Season", ""),
                "Crop_Year": inp.get("Crop_Year", ""),
                "M1_Predicted_Yield": m1.get("predicted_yield") if m1.get("ok") else None,
                "M1_Unit": m1.get("unit", "") if m1.get("ok") else "",
                "M1_Peer_Median": m1.get("crop_peer_median") if m1.get("ok") else None,
                "M2_Recommended_Crop": m2.get("recommended_crop", "") if m2.get("ok") else "",
                "M2_Confidence": m2.get("confidence") if m2.get("ok") else None,
                "M2_Planned_Match": m2.get("planned_crop_match") if m2.get("ok") else None,
                "M3_Cluster_ID": m3.get("cluster_id") if m3.get("ok") else None,
                "M3_Cluster_Name": m3.get("cluster_name", "") if m3.get("ok") else "",
                "M3_Peer_Avg_Yield_t_ha": m3.get("peer_avg_yield_tonnes_ha") if m3.get("ok") else None,
                "M3_Centroid_Dist": m3.get("distance_to_centroid") if m3.get("ok") else None,
                "OOD_Severity": res["ood_severity"],
                "OOD_Flag_Count": len(res["ood_flags"]),
                "Warning_Count": len(res["warnings"]),
                "OOD_Summary": " | ".join(res["ood_flags"][:3]) if res["ood_flags"] else (
                    " | ".join(res["warnings"][:2]) if res["warnings"] else "In-distribution"
                ),
                "Scenario_Note": inp.get("Scenario_Note", ""),
            })
        return pd.DataFrame(rows)

    # Backward-compatible alias
    def predict_batch(self, df: pd.DataFrame) -> pd.DataFrame:
        return self.predict_batch_dataframe(df)

    def get_model_summary_table(self) -> pd.DataFrame:
        """Return a concise summary table of loaded model artifacts and test metrics."""
        m1_test = self.m1_metrics.get("test_metrics", {})
        m2_test = self.m2_metrics.get("test_metrics", {})
        m3_sel = self.m3_metrics.get("selected_metrics", {})

        return pd.DataFrame([
            {
                "Member": "Member 1",
                "Task": "Crop Yield Regression",
                "Loaded": self.status["m1"]["loaded"],
                "Model": self.m1_metrics.get("selected_model", "N/A"),
                "Primary_Metric": (
                    f"R2(log1p)={m1_test.get('r2_log1p', 'N/A'):.4f}, "
                    f"RMSLE={m1_test.get('rmsle', 'N/A'):.4f}"
                    if isinstance(m1_test.get("r2_log1p"), (int, float)) else "N/A"
                ),
                "Secondary_Metric": (
                    f"Non-Coconut MAE={m1_test.get('mae_non_coconut_tonnes', 'N/A'):.3f} t/ha"
                    if isinstance(m1_test.get("mae_non_coconut_tonnes"), (int, float)) else "N/A"
                ),
            },
            {
                "Member": "Member 2",
                "Task": "Crop Suitability Classification",
                "Loaded": self.status["m2"]["loaded"],
                "Model": self.m2_metrics.get("selected_model", "N/A"),
                "Primary_Metric": (
                    f"Macro-F1={m2_test.get('macro_f1', 'N/A'):.4f}, "
                    f"Acc={m2_test.get('accuracy', 'N/A'):.4f}"
                    if isinstance(m2_test.get("macro_f1"), (int, float)) else "N/A"
                ),
                "Secondary_Metric": (
                    f"Log-Loss={m2_test.get('log_loss', 'N/A'):.4f}"
                    if isinstance(m2_test.get("log_loss"), (int, float)) else "N/A"
                ),
            },
            {
                "Member": "Member 3",
                "Task": "Farm Condition Clustering",
                "Loaded": self.status["m3"]["loaded"],
                "Model": f"{self.m3_metrics.get('selected_model', 'KMeans')} (K={self.m3_metrics.get('selected_k', 'N/A')})",
                "Primary_Metric": (
                    f"Silhouette={m3_sel.get('silhouette', 'N/A'):.4f}"
                    if isinstance(m3_sel.get("silhouette"), (int, float)) else "N/A"
                ),
                "Secondary_Metric": (
                    f"Davies-Bouldin={m3_sel.get('davies_bouldin', 'N/A'):.4f}"
                    if isinstance(m3_sel.get("davies_bouldin"), (int, float)) else "N/A"
                ),
            },
        ])
