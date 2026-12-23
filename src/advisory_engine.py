"""Synthesized bilingual (English / Kannada) advisory engine, diagnostic charts, and HTML exporter."""

from __future__ import annotations

import base64
import html
import io
from datetime import datetime
from pathlib import Path
from typing import Any

import matplotlib.pyplot as plt
import numpy as np

import config

RISK_BADGES = {
    "LOW": ("LOW RISK - Normal Conditions", "#14532D", "#E7F6EC"),
    "MODERATE": ("MODERATE RISK - Monitor Closely", "#92400E", "#FEF3C7"),
    "HIGH": ("HIGH RISK - Agronomic Stress Detected", "#991B1B", "#FEE2E2"),
    "OOD_CAUTION": ("OOD CAUTION - Consult Local KVK First", "#991B1B", "#FEE2E2"),
}

RISK_BADGES_KN = {
    "LOW": ("ಕಡಿಮೆ ಅಪಾಯ - ಸಾಮಾನ್ಯ ಪರಿಸ್ಥಿತಿ", "#14532D", "#E7F6EC"),
    "MODERATE": ("ಮಧ್ಯಮ ಅಪಾಯ - ಹತ್ತಿರದಿಂದ ಗಮನಿಸಿ", "#92400E", "#FEF3C7"),
    "HIGH": ("ಹೆಚ್ಚಿನ ಅಪಾಯ - ಕೃಷಿ ಒತ್ತಡ ಕಂಡುಬಂದಿದೆ", "#991B1B", "#FEE2E2"),
    "OOD_CAUTION": ("OOD ಎಚ್ಚರಿಕೆ - ಮೊದಲು KVK ಸಂಪರ್ಕಿಸಿ", "#991B1B", "#FEE2E2"),
}


def _norm_lang(lang: str | None) -> str:
    return "kn" if str(lang or "en").strip().lower() == "kn" else "en"


def generate_advisory(result: dict[str, Any], inputs: dict[str, Any], lang: str = "en") -> dict[str, Any]:
    """Synthesize concise, actionable guidance in English or Kannada combining M1, M2, M3, and OOD checks."""
    lang_code = _norm_lang(lang)
    is_kn = lang_code == "kn"
    cleaned = result["validation"]["cleaned_inputs"]
    ood_severity = result["ood_severity"]
    ood_flags = result["ood_flags"]
    m1, m2, m3 = result["m1"], result["m2"], result["m3"]
    peer_comp = result.get("peer_comparison", [])

    actions: list[str] = []
    stress_points = 0

    if ood_severity == "HIGH_OOD":
        actions.append(
            "ತರಬೇತಿ ವ್ಯಾಪ್ತಿಯ ಹೊರಗಿನ (Out-of-distribution) ಮಾಹಿತಿ ಕಂಡುಬಂದಿದೆ: ಈ ಎಲ್ಲಾ ಅಂದಾಜುಗಳನ್ನು ಕಡಿಮೆ-ವಿಶ್ವಾಸದ "
            "ಪ್ರಾಥಮಿಕ ಮೌಲ್ಯಮಾಪನವಾಗಿ ಮಾತ್ರ ಪರಿಗಣಿಸಿ ಮತ್ತು ಪ್ರಮಾಣೀಕೃತ ಮಣ್ಣು ಪರೀಕ್ಷೆಯೊಂದಿಗೆ ಹತ್ತಿರದ ಕೃಷಿ ವಿಜ್ಞಾನ ಕೇಂದ್ರ (KVK) ಅನ್ನು ಸಂಪರ್ಕಿಸಿ."
            if is_kn else
            "Out-of-distribution inputs detected: treat all forecasts as low-confidence screening "
            "estimates and verify with your nearest Krishi Vigyan Kendra (KVK) using a certified soil test."
        )
    elif ood_severity == "CAUTION":
        actions.append(
            "ಎಚ್ಚರಿಕೆ ಸೂಚನೆ: ಒಂದು ಅಥವಾ ಹೆಚ್ಚಿನ ಮೌಲ್ಯಗಳು ಡೇಟಾಸೆಟ್ ಮಿತಿಗಳ ಸಮೀಪದಲ್ಲಿವೆ ಅಥವಾ ಐತಿಹಾಸಿಕ ತರಬೇತಿ ಅವಧಿಯ (2016) "
            "ನಂತರದವು. ಅಂದಾಜುಗಳನ್ನು ಸೂಚಕ ಯೋಜನಾ ವ್ಯಾಪ್ತಿಯಾಗಿ ಮಾತ್ರ ಪರಿಗಣಿಸಿ."
            if is_kn else
            "Input caution notice: one or more fields sit near dataset tails or after the historical "
            "training cutoff (2016). Treat predictions as indicative planning ranges."
        )

    # Soil pH check
    ph = float(cleaned.get("ph", 6.5))
    if ph < 5.5:
        stress_points += 2 if ph < 4.5 else 1
        actions.append(
            f"ಆಮ್ಲೀಯ ಮಣ್ಣು (pH {ph:.2f}): ಪ್ರಯೋಗಾಲಯ ಪರೀಕ್ಷೆಯ ನಂತರ pH ಅನ್ನು 6.0-7.0 ಕ್ಕೆ ತರಲು ಕೃಷಿ ಸುಣ್ಣದ (lime) ಬಳಕೆಯನ್ನು ಪರಿಶೀಲಿಸಿ."
            if is_kn else
            f"Acidic soil (pH {ph:.2f}): evaluate agricultural lime amendment after lab testing to raise pH toward 6.0-7.0."
        )
    elif ph > 7.8:
        stress_points += 2 if ph > 8.8 else 1
        actions.append(
            f"ಕ್ಷಾರೀಯ ಮಣ್ಣು (pH {ph:.2f}): ಸಾವಯವ ಗೊಬ್ಬರ/FYM ಬೆರೆಸಿ ಮತ್ತು ಸೋಡಿಸಿಟಿ ನಿಯಂತ್ರಣಕ್ಕೆ ಜಿಪ್ಸಮ್ ಅಗತ್ಯವಿದೆಯೇ ಎಂದು ಪರಿಶೀಲಿಸಿ."
            if is_kn else
            f"Alkaline soil (pH {ph:.2f}): incorporate organic compost/FYM and check whether gypsum is warranted for sodicity."
        )
    else:
        actions.append(
            f"ಮಣ್ಣಿನ pH ({ph:.2f}) ಹೆಚ್ಚಿನ ಬೆಳೆಗಳಿಗೆ ಸೂಕ್ತ ಪೋಷಕಾಂಶ ಲಭ್ಯತೆಯ ವ್ಯಾಪ್ತಿಯಲ್ಲಿದೆ (5.5-7.8)."
            if is_kn else
            f"Soil pH ({ph:.2f}) falls within the optimal nutrient-availability band (5.5-7.8) for most field crops."
        )

    # NPK nutrient balance
    n_val = float(cleaned.get("N", 50))
    p_val = float(cleaned.get("P", 50))
    k_val = float(cleaned.get("K", 40))

    if n_val < 25:
        stress_points += 1
        actions.append(
            f"ಕಡಿಮೆ ಸಾರಜನಕ (N={n_val:.0f}): ಬೆಳವಣಿಗೆಗೆ ಸಹಾಯ ಮಾಡಲು ಹಂತಹಂತವಾಗಿ ಸಾರಜನಕ ಗೊಬ್ಬರ ನೀಡಿ ಅಥವಾ ದ್ವಿದಳ ಧಾನ್ಯಗಳ ಮಿಶ್ರಬೆಳೆ ಯೋಜಿಸಿ."
            if is_kn else
            f"Low Nitrogen (N={n_val:.0f}): plan split-dose nitrogen management or legume intercropping to support vegetative growth."
        )
    elif n_val > 130:
        stress_points += 1
        actions.append(
            f"ಹೆಚ್ಚಿನ ಸಾರಜನಕ (N={n_val:.0f}): ಬೆಳೆ ಬೀಳುವುದು, ಕೀಟಗಳ ಕಾಟ ಮತ್ತು ಪೋಷಕಾಂಶ ಸೋರಿಕೆಯನ್ನು ತಡೆಯಲು ಹೆಚ್ಚುವರಿ ಯೂರಿಯಾ ಬಳಕೆಯನ್ನು ತಪ್ಪಿಸಿ."
            if is_kn else
            f"Elevated Nitrogen (N={n_val:.0f}): avoid excess urea application to limit lodging, pest pressure, and nitrate leaching."
        )

    if p_val < 20:
        stress_points += 1
        actions.append(
            f"ಕಡಿಮೆ ರಂಜಕ (P={p_val:.0f}): ಬೇರಿನ ಬಲಿಷ್ಠ ಬೆಳವಣಿಗೆಗೆ ಮೂಲ ರಂಜಕ ಗೊಬ್ಬರ ಅಥವಾ PSB ಜೈವಿಕ ಗೊಬ್ಬರವನ್ನು ಪರಿಗಣಿಸಿ."
            if is_kn else
            f"Low Phosphorus (P={p_val:.0f}): consider basal phosphate or PSB bio-fertilizer for stronger root establishment."
        )

    if k_val < 20:
        stress_points += 1
        actions.append(
            f"ಕಡಿಮೆ ಪೊಟ್ಯಾಸಿಯಮ್ (K={k_val:.0f}): ಬರ ನಿರೋಧಕತೆ ಮತ್ತು ಕಾಳು ತುಂಬಲು ಪೊಟ್ಯಾಶ್ ಸಹಾಯಕ; ಪ್ರಮಾಣವನ್ನು ಕೃಷಿ ತಜ್ಞರೊಂದಿಗೆ ಪರಿಶೀಲಿಸಿ."
            if is_kn else
            f"Low Potassium (K={k_val:.0f}): potash supports drought resilience and grain filling; review dosage with your agronomist."
        )

    # Weather / Moisture stress
    temp = float(cleaned.get("temperature", 25))
    hum = float(cleaned.get("humidity", 70))
    rain = float(cleaned.get("rainfall", 100))

    if rain < 45:
        stress_points += 1
        actions.append(
            f"ಕಡಿಮೆ ಋತುವಿನ ಮಳೆ ({rain:.1f} mm): ಹನಿ/ತುಂತುರು ನೀರಾವರಿ, ಮಲ್ಚಿಂಗ್ ಅಥವಾ ಬರ-ಸಹಿಷ್ಣು ಸಿರಿಧಾನ್ಯ ಮತ್ತು ಬೇಳೆಕಾಳುಗಳಿಗೆ ಆದ್ಯತೆ ನೀಡಿ."
            if is_kn else
            f"Low seasonal rainfall ({rain:.1f} mm): prioritize drip/sprinkler irrigation, mulching, or drought-tolerant pulses and millets."
        )
    elif rain > 240:
        stress_points += 1
        actions.append(
            f"ಭಾರಿ ಋತುವಿನ ಮಳೆ ({rain:.1f} mm): ನೀರು ನಿಲ್ಲುವುದು, ಬೇರು ಕೊಳೆಯುವುದು ಮತ್ತು ಶಿಲೀಂಧ್ರ ರೋಗವನ್ನು ತಡೆಯಲು ಬಸಿಕಾಲುವೆಗಳನ್ನು ಸಿದ್ಧವಾಗಿಡಿ."
            if is_kn else
            f"Heavy seasonal rainfall ({rain:.1f} mm): maintain drainage channels to reduce waterlogging, root rot, and fungal blight."
        )

    if temp > 38:
        stress_points += 1
        actions.append(
            f"ಉಷ್ಣ ಒತ್ತಡದ ಅಪಾಯ ({temp:.1f} C): ಬೆಳಿಗ್ಗೆ ಅಥವಾ ಸಂಜೆ ನೀರಾವರಿ ನೀಡಿ ಮತ್ತು ಮಣ್ಣಿನ ತೇವಾಂಶ ಉಳಿಸಲು ಮಲ್ಚಿಂಗ್ ಮಾಡಿ."
            if is_kn else
            f"Heat stress risk ({temp:.1f} C): schedule irrigation in early morning or evening and apply residue mulching."
        )
    elif temp < 12:
        stress_points += 1
        actions.append(
            f"ಕಡಿಮೆ ತಾಪಮಾನ ({temp:.1f} C): ಚಳಿ ಒತ್ತಡದಿಂದ ಸಸಿಗಳನ್ನು ರಕ್ಷಿಸಿ ಮತ್ತು ತಂಪು-ಋತುವಿನ ತಳಿಗಳಿಗೆ ಆದ್ಯತೆ ನೀಡಿ."
            if is_kn else
            f"Cool temperature ({temp:.1f} C): protect seedlings against cold stress and favor cool-season cultivars."
        )

    if hum > 88:
        actions.append(
            f"ಹೆಚ್ಚಿನ ತೇವಾಂಶ ({hum:.1f}%): ಆರಂಭಿಕ ಶಿಲೀಂಧ್ರ ಲಕ್ಷಣಗಳಿಗಾಗಿ ಎಲೆಗಳನ್ನು ನಿಯಮಿತವಾಗಿ ಪರಿಶೀಲಿಸಿ ಮತ್ತು ಸರಿಯಾದ ಸಸ್ಯ ಅಂತರ ಕಾಪಾಡಿ."
            if is_kn else
            f"High humidity ({hum:.1f}%): scout foliage regularly for early fungal symptoms and ensure proper crop spacing."
        )

    # Member 2 suitability alignment
    if m2.get("ok"):
        rec = m2["recommended_crop"]
        conf = m2["confidence"] * 100.0
        if m2.get("planned_crop_match"):
            actions.append(
                f"ಬೆಳೆ ಹೊಂದಾಣಿಕೆ ದೃಢಪಟ್ಟಿದೆ: ನೀವು ಯೋಜಿಸಿದ ಬೆಳೆ ({m2['planned_crop']}) ಅತ್ಯುತ್ತಮ ಸೂಕ್ತ ಬೆಳೆಗೆ ({rec.title()}, {conf:.1f}% ವಿಶ್ವಾಸ) ಹೊಂದಿಕೆಯಾಗುತ್ತದೆ."
                if is_kn else
                f"Crop alignment confirmed: planned crop ({m2['planned_crop']}) matches the top suitability pick ({rec.title()}, {conf:.1f}% confidence)."
            )
        else:
            actions.append(
                f"ವೈವಿಧ್ಯೀಕರಣ ಸಲಹೆ: ನಿಮ್ಮ ಮಣ್ಣು ಮತ್ತು ಹವಾಮಾನವು {m2['planned_crop']} ಗಿಂತ {rec.title()} ({conf:.1f}% ವಿಶ್ವಾಸ) ಬೆಳೆಗೆ ಹೆಚ್ಚು ಹೊಂದಿಕೆಯಾಗುತ್ತದೆ. ದೊಡ್ಡ ವಿಸ್ತೀರ್ಣಕ್ಕೆ ಬದಲಾಯಿಸುವ ಮೊದಲು ಸಣ್ಣ ಪ್ರಾಯೋಗಿಕ ಜಮೀನಿನಲ್ಲಿ ಪ್ರಯತ್ನಿಸಿ."
                if is_kn else
                f"Diversification insight: soil and climate align more closely with {rec.title()} ({conf:.1f}% confidence) than {m2['planned_crop']}. Consider a small pilot plot before shifting acreage."
            )

    # Member 1 benchmark comparison
    if m1.get("ok") and m1.get("crop_peer_median"):
        py = m1["predicted_yield"]
        pm = m1["crop_peer_median"]
        unit = m1["unit"]
        if py < pm * 0.85:
            stress_points += 1
            actions.append(
                f"ಇಳುವರಿ ಮಾನದಂಡಕ್ಕಿಂತ ಕಡಿಮೆ: ಅಂದಾಜು {py:.2f} {unit} vs {pm:.2f} {unit} ({m1['peer_benchmark_label']}). ಬೀಜದ ಗುಣಮಟ್ಟ, ನೀರಾವರಿ ಸಮಯ ಮತ್ತು ಪೋಷಕಾಂಶ ಸಮತೋಲನವನ್ನು ಪರಿಶೀಲಿಸಿ."
                if is_kn else
                f"Yield below benchmark: forecast {py:.2f} {unit} vs {pm:.2f} {unit} ({m1['peer_benchmark_label']}). Review seed vigor, irrigation timing, and nutrient balance."
            )
        elif py > pm * 1.15:
            actions.append(
                f"ಉತ್ತಮ ಇಳುವರಿ ನಿರೀಕ್ಷೆ: ಅಂದಾಜು {py:.2f} {unit} ಮಾನದಂಡಕ್ಕಿಂತ ({pm:.2f} {unit}, {m1['peer_benchmark_label']}) ಹೆಚ್ಚಾಗಿದೆ. ಸಮಯೋಚಿತ ಕೊಯ್ಲು ಮತ್ತು ಒಣ ಶೇಖರಣಾ ವ್ಯವಸ್ಥೆಯನ್ನು ಯೋಜಿಸಿ."
                if is_kn else
                f"Strong yield outlook: forecast {py:.2f} {unit} exceeds {pm:.2f} {unit} ({m1['peer_benchmark_label']}). Plan timely harvest and dry storage capacity."
            )
        else:
            actions.append(
                f"ಇಳುವರಿ ಸಮತೋಲಿತವಾಗಿದೆ: ಅಂದಾಜು {py:.2f} {unit} ಐತಿಹಾಸಿಕ ಮಾನದಂಡ {pm:.2f} {unit} ({m1['peer_benchmark_label']}) ಗೆ ಹೊಂದಿಕೆಯಾಗುತ್ತದೆ."
                if is_kn else
                f"Yield on track: forecast {py:.2f} {unit} aligns with historical benchmark {pm:.2f} {unit} ({m1['peer_benchmark_label']})."
            )

    # Highlight largest cluster deviation
    major_devs = [d for d in peer_comp if d.get("is_major_deviation")]
    if major_devs and m3.get("ok"):
        top_dev = max(major_devs, key=lambda d: abs(d["deviation_pct"]))
        if is_kn:
            direction_kn = "ಹೆಚ್ಚಾಗಿದೆ" if top_dev["deviation_pct"] > 0 else "ಕಡಿಮೆಯಾಗಿದೆ"
            actions.append(
                f"ಸಮಾನ ಜಮೀನು ಗುಂಪಿನಿಂದ ಪ್ರಮುಖ ವ್ಯತ್ಯಾಸ (ಗುಂಪು {m3['cluster_id']}): {top_dev['label']} ಮೌಲ್ಯವು ಗುಂಪಿನ ಸರಾಸರಿಗಿಂತ "
                f"{abs(top_dev['deviation_pct']):.0f}% {direction_kn} ({top_dev['farm_value']} vs {top_dev['peer_mean']} {top_dev['unit']})."
            )
        else:
            direction = "above" if top_dev["deviation_pct"] > 0 else "below"
            actions.append(
                f"Largest peer-group shift (Cluster {m3['cluster_id']}): {top_dev['label']} is "
                f"{abs(top_dev['deviation_pct']):.0f}% {direction} cluster mean ({top_dev['farm_value']} vs {top_dev['peer_mean']} {top_dev['unit']})."
            )

    # Risk badge classification
    if ood_severity == "HIGH_OOD":
        risk_key = "OOD_CAUTION"
    elif stress_points >= 3:
        risk_key = "HIGH"
    elif stress_points >= 1:
        risk_key = "MODERATE"
    else:
        risk_key = "LOW"

    badge_map = RISK_BADGES_KN if is_kn else RISK_BADGES
    badge_text, badge_color, badge_bg = badge_map[risk_key]

    # Executive one-line summary
    parts = []
    if m1.get("ok"):
        parts.append(
            f"{m1['crop']} ಗಾಗಿ ಅಂದಾಜು ಇಳುವರಿ {m1['predicted_yield']:.2f} {m1['unit']}"
            if is_kn else
            f"Forecast {m1['predicted_yield']:.2f} {m1['unit']} for {m1['crop']}"
        )
    if m2.get("ok"):
        parts.append(
            f"ಮಣ್ಣಿಗೆ ಅತ್ಯುತ್ತಮ ಬೆಳೆ {m2['recommended_crop'].title()} ({m2['confidence']*100:.1f}%)"
            if is_kn else
            f"top soil-matched crop is {m2['recommended_crop'].title()} ({m2['confidence']*100:.1f}%)"
        )
    if m3.get("ok"):
        parts.append(
            f"ನಿಯೋಜಿತ ಗುಂಪು: {m3['cluster_name']}"
            if is_kn else
            f"assigned to {m3['cluster_name']}"
        )
    if parts:
        summary = "; ".join(parts) + "."
    else:
        summary = "ಸಲಹಾ ಸಾರಾಂಶ ಲಭ್ಯವಿಲ್ಲ." if is_kn else "Advisory summary unavailable."

    return {
        "lang": lang_code,
        "risk_key": risk_key,
        "risk_badge": badge_text,
        "risk_color": badge_color,
        "risk_bg": badge_bg,
        "summary": summary,
        "actions": actions,
        "major_deviations": major_devs,
        "generated_at": datetime.now().strftime("%Y-%m-%d %H:%M"),
        "ood_count": len(ood_flags),
    }


def create_dashboard_figure(result: dict[str, Any], inputs: dict[str, Any] | None = None) -> plt.Figure:
    """Create a 3-panel English matplotlib diagnostic figure for reports and notebook checks."""
    cleaned = result["validation"]["cleaned_inputs"]
    m1, m2, m3 = result["m1"], result["m2"], result["m3"]

    fig, axes = plt.subplots(1, 3, figsize=(15.5, 4.6), dpi=110)
    fig.patch.set_facecolor("#FFFFFF")

    # Panel 1: Farm vs Cluster Centroid (% ratio)
    ax1 = axes[0]
    feats = ["N", "P", "K", "temperature", "humidity", "ph", "rainfall"]
    short_labels = ["N", "P", "K", "Temp", "Hum", "pH", "Rain"]
    if m3.get("ok") and m3.get("centroid"):
        centroid = m3["centroid"]
        pcts = []
        for f in feats:
            cval = max(float(centroid.get(f, 1.0)), 1e-3)
            uval = float(cleaned.get(f, cval))
            pcts.append(float(np.clip(uval / cval * 100.0, 0.0, 250.0)))
        y_pos = np.arange(len(feats))
        colors = ["#2E6F54" if 75 <= p <= 125 else "#B45309" if 50 <= p <= 150 else "#B91C1C" for p in pcts]
        ax1.barh(y_pos, pcts, color=colors, height=0.6, edgecolor="#163A2B", linewidth=0.35)
        ax1.axvline(100.0, color="#163A2B", linestyle="--", linewidth=1.3, label="Peer Mean (100%)")
        ax1.set_yticks(y_pos)
        ax1.set_yticklabels(short_labels, fontsize=9)
        ax1.invert_yaxis()
        ax1.set_xlim(0, 270)
        ax1.set_xlabel("% of Cluster Mean (capped 250%)", fontsize=9)
        ax1.set_title(f"Farm vs Cluster Peer Mean\n(Cluster {m3['cluster_id']})", fontsize=10, fontweight="bold", color="#163A2B")
        for i, p in enumerate(pcts):
            ax1.text(min(p + 5, 252), i, f"{p:.0f}%", va="center", fontsize=8)
        ax1.legend(loc="lower right", fontsize=8)
    else:
        ax1.text(0.5, 0.5, "M3 Cluster Unavailable", ha="center", va="center", fontsize=11)
        ax1.set_title("Farm vs Peer Profile", fontsize=10, fontweight="bold")
    ax1.grid(axis="x", alpha=0.22)
    ax1.spines["top"].set_visible(False)
    ax1.spines["right"].set_visible(False)

    # Panel 2: Top-3 Suitable Crops
    ax2 = axes[1]
    if m2.get("ok") and m2.get("top_3"):
        top3 = m2["top_3"]
        crops = [t["crop"].title() for t in top3][::-1]
        probs = [t["prob"] * 100.0 for t in top3][::-1]
        bar_cols = ["#93B8A7"] * (len(crops) - 1) + ["#163A2B"]
        ax2.barh(crops, probs, color=bar_cols, height=0.52, edgecolor="#163A2B", linewidth=0.35)
        ax2.set_xlim(0, max(108, max(probs) * 1.15))
        ax2.set_xlabel("Model Probability (%)", fontsize=9)
        ax2.set_title(f"Top-3 Suitable Crops\n(Best: {m2['recommended_crop'].title()})", fontsize=10, fontweight="bold", color="#163A2B")
        for i, p in enumerate(probs):
            ax2.text(min(p + 1.8, 99), i, f"{p:.1f}%", va="center", fontsize=8.5, fontweight="bold" if i == len(probs) - 1 else "normal")
    else:
        ax2.text(0.5, 0.5, "M2 Classifier Unavailable", ha="center", va="center", fontsize=11)
        ax2.set_title("Crop Suitability", fontsize=10, fontweight="bold")
    ax2.grid(axis="x", alpha=0.22)
    ax2.spines["top"].set_visible(False)
    ax2.spines["right"].set_visible(False)

    # Panel 3: Yield Forecast vs Benchmarks
    ax3 = axes[2]
    if m1.get("ok"):
        labels_b = ["Predicted\nYield"]
        vals_b = [m1["predicted_yield"]]
        cols_b = ["#163A2B"]
        if m1.get("crop_peer_median") is not None:
            labels_b.append("Crop/State\nMedian")
            vals_b.append(m1["crop_peer_median"])
            cols_b.append("#5B6470")
        if (not m1.get("is_coconut_nuts_per_ha")) and m3.get("ok") and m3.get("peer_avg_yield_tonnes_ha") is not None:
            labels_b.append("Cluster Peer\nAvg Yield")
            vals_b.append(m3["peer_avg_yield_tonnes_ha"])
            cols_b.append("#2E6F54")
        bars = ax3.bar(labels_b, vals_b, color=cols_b, width=0.52, edgecolor="#111827", linewidth=0.35)
        ax3.set_ylabel(f"Yield ({m1['unit']})", fontsize=9)
        ax3.set_title(f"Yield Forecast: {m1['crop']}\n({m1['state']} - {m1['season']})", fontsize=10, fontweight="bold", color="#163A2B")
        ymax = max(vals_b) * 1.28 if max(vals_b) > 0 else 1.0
        ax3.set_ylim(0, ymax)
        for bar, v in zip(bars, vals_b):
            ax3.text(bar.get_x() + bar.get_width() / 2, v + ymax * 0.03, f"{v:.2f}", ha="center", va="bottom", fontsize=9, fontweight="bold")
    else:
        ax3.text(0.5, 0.5, "M1 Yield Model Unavailable", ha="center", va="center", fontsize=11)
        ax3.set_title("Yield Forecast", fontsize=10, fontweight="bold")
    ax3.grid(axis="y", alpha=0.22)
    ax3.spines["top"].set_visible(False)
    ax3.spines["right"].set_visible(False)

    ood_sev = result.get("ood_severity", "NORMAL")
    sup_suffix = " [HIGH OOD ALERT]" if ood_sev == "HIGH_OOD" else (" [CAUTION]" if ood_sev == "CAUTION" else "")
    fig.suptitle(f"KisanMitra Integrated Farm Diagnostic Dashboard{sup_suffix}", fontsize=12.2, fontweight="bold", color="#163A2B", y=1.02)
    fig.tight_layout()
    return fig


def _fig_to_base64_png(fig: plt.Figure) -> str:
    buf = io.BytesIO()
    fig.savefig(buf, format="png", dpi=110, bbox_inches="tight", facecolor="#FFFFFF")
    buf.seek(0)
    return base64.b64encode(buf.read()).decode("ascii")


def render_advisory_html(
    result: dict[str, Any],
    advisory: dict[str, Any],
    inputs: dict[str, Any],
    fig: plt.Figure | None = None,
    include_chart: bool = True,
    lang: str = "en",
) -> str:
    """Render a clean, standalone English or Kannada HTML advisory card (zero external CDNs)."""
    lang_code = _norm_lang(lang or advisory.get("lang"))
    is_kn = lang_code == "kn"
    m1, m2, m3 = result["m1"], result["m2"], result["m3"]
    cleaned = result["validation"]["cleaned_inputs"]
    ood_sev = result.get("ood_severity", "NORMAL")
    ood_flags = result.get("ood_flags", [])
    warnings = result.get("warnings", [])

    def esc(x: Any) -> str:
        return html.escape(str(x))

    # Reliability strip
    if ood_sev == "HIGH_OOD":
        items = "".join(f"<li>{esc(f)}</li>" for f in ood_flags)
        hdr = (
            f"ಹೆಚ್ಚಿನ OOD ಎಚ್ಚರಿಕೆ — ವಿಶ್ವಾಸಾರ್ಹತೆ ಸೂಚನೆ ({len(ood_flags)} ಎಚ್ಚರಿಕೆಗಳು)"
            if is_kn else
            f"HIGH OOD ALERT — Input Reliability Warning ({len(ood_flags)} flag(s))"
        )
        ood_html = f"""
        <div style="background:#FEE2E2;border:1px solid #FECACA;border-left:4px solid #991B1B;padding:12px 16px;border-radius:8px;margin:12px 0;">
          <strong style="color:#991B1B;">{esc(hdr)}</strong>
          <ul style="margin:6px 0 0 18px;color:#7F1D1D;font-size:13px;line-height:1.45;">{items}</ul>
        </div>
        """
    elif ood_sev == "CAUTION":
        items = "".join(f"<li>{esc(w)}</li>" for w in warnings[:6])
        hdr = (
            f"ಎಚ್ಚರಿಕೆ — ಅವಧಿ ಅಥವಾ ಗಡಿ ಮೌಲ್ಯ ಸೂಚನೆ ({len(warnings)} ಸೂಚನೆಗಳು)"
            if is_kn else
            f"CAUTION — Temporal or Tail Notice ({len(warnings)} note(s))"
        )
        ood_html = f"""
        <div style="background:#FEF3C7;border:1px solid #FDE68A;border-left:4px solid #92400E;padding:10px 14px;border-radius:8px;margin:12px 0;">
          <strong style="color:#92400E;">{esc(hdr)}</strong>
          <ul style="margin:5px 0 0 18px;color:#78350F;font-size:13px;line-height:1.45;">{items}</ul>
        </div>
        """
    else:
        normal_txt = (
            "<strong>ಸಾಮಾನ್ಯ — ತರಬೇತಿ ವ್ಯಾಪ್ತಿಯಲ್ಲಿರುವ ಮೌಲ್ಯಗಳು:</strong> ಎಲ್ಲಾ ನಮೂದಿಸಿದ ಮೌಲ್ಯಗಳು ಐತಿಹಾಸಿಕ ತರಬೇತಿ ವ್ಯಾಪ್ತಿಯಲ್ಲಿವೆ."
            if is_kn else
            "<strong>NORMAL — In-Distribution Inputs:</strong> All submitted values fall inside historical training bounds."
        )
        ood_html = f"""
        <div style="background:#E7F6EC;border:1px solid #BBF7D0;border-left:4px solid #14532D;padding:10px 14px;border-radius:8px;margin:12px 0;font-size:13px;color:#14532D;">
          {normal_txt}
        </div>
        """

    # KPI values
    unavail = "ಲಭ್ಯವಿಲ್ಲ" if is_kn else "Unavailable"
    m1_val = f"{m1['predicted_yield']:.2f} {esc(m1['unit'])}" if m1.get("ok") else unavail
    m1_range = (
        f"{'ವ್ಯಾಪ್ತಿ' if is_kn else 'Range'}: {m1['expected_range'][0]:.2f} - {m1['expected_range'][1]:.2f} {esc(m1['unit'])}"
        if (m1.get("ok") and m1.get("expected_range")) else ""
    )
    m1_bench = (
        f"{'ಮಾನದಂಡ' if is_kn else 'Benchmark'}: {m1['crop_peer_median']:.2f} {esc(m1['unit'])} ({esc(m1['peer_benchmark_label'])})"
        if (m1.get("ok") and m1.get("crop_peer_median") is not None) else ""
    )
    m2_val = esc(m2["recommended_crop"].title()) if m2.get("ok") else unavail
    m2_sub = (
        f"{m2['confidence']*100:.1f}% {'ಉನ್ನತ ವರ್ಗದ ವಿಶ್ವಾಸ' if is_kn else 'top-class confidence'}"
        if m2.get("ok") else ""
    )
    m3_val = esc(m3["cluster_name"]) if m3.get("ok") else unavail
    m3_sub = (
        f"{'ಪಾಲು' if is_kn else 'Share'}: {m3['share_pct']:.1f}% | {'ಸಮಾನ ಗುಂಪಿನ ಸರಾಸರಿ' if is_kn else 'Peer avg'}: {m3['peer_avg_yield_tonnes_ha']:.2f} t/ha"
        if (m3.get("ok") and m3.get("peer_avg_yield_tonnes_ha") is not None and m3.get("share_pct") is not None)
        else (esc(m3.get("description", "")) if m3.get("ok") else "")
    )

    # Chart PNG
    chart_html = ""
    if include_chart:
        close_after = False
        if fig is None:
            fig = create_dashboard_figure(result, inputs)
            close_after = True
        b64 = _fig_to_base64_png(fig)
        if close_after:
            plt.close(fig)
        chart_html = f"""
        <div style="margin:14px 0;text-align:center;">
          <img src="data:image/png;base64,{b64}" style="max-width:100%;height:auto;border:1px solid #E4E7E2;border-radius:10px;" alt="KisanMitra Diagnostic Dashboard"/>
        </div>
        """

    action_items = "".join(f"<li style='margin-bottom:6px;'>{esc(a)}</li>" for a in advisory["actions"])
    farm_id = esc(inputs.get("Farm_ID", "Advisory Entry"))
    if is_kn:
        snapshot = (
            f"<strong>ಜಮೀನು:</strong> {farm_id} &nbsp;|&nbsp; "
            f"<strong>ರಾಜ್ಯ:</strong> {esc(cleaned.get('State'))} &nbsp;|&nbsp; "
            f"<strong>ಯೋಜಿತ ಬೆಳೆ:</strong> {esc(cleaned.get('Crop'))} ({esc(cleaned.get('Season'))}, {int(round(float(cleaned.get('Crop_Year', 2016))))}) &nbsp;|&nbsp; "
            f"<strong>ವಿಸ್ತೀರ್ಣ:</strong> {float(cleaned.get('Area', 0)):.1f} ha &nbsp;|&nbsp; "
            f"<strong>NPK:</strong> {float(cleaned.get('N', 0)):.0f}/{float(cleaned.get('P', 0)):.0f}/{float(cleaned.get('K', 0)):.0f} &nbsp;|&nbsp; "
            f"<strong>pH:</strong> {float(cleaned.get('ph', 0)):.2f} &nbsp;|&nbsp; "
            f"<strong>ತಾಪಮಾನ:</strong> {float(cleaned.get('temperature', 0)):.1f} C &nbsp;|&nbsp; "
            f"<strong>ತೇವಾಂಶ:</strong> {float(cleaned.get('humidity', 0)):.1f}% &nbsp;|&nbsp; "
            f"<strong>ಮಳೆ:</strong> {float(cleaned.get('rainfall', 0)):.1f} mm"
        )
        rpt_title = "ಕಿಸಾನ್‌ಮಿತ್ರ — ಸಮಗ್ರ ಕೃಷಿ ಸಲಹಾ ವರದಿ"
        rpt_sub = "ಸಮಗ್ರ ಬೆಳೆ ಇಳುವರಿ, ಸೂಕ್ತತೆ ಮತ್ತು ಕೃಷಿ-ಹವಾಮಾನ ಸಲಹೆ"
        gen_lbl = "ರಚಿಸಲಾಗಿದೆ"
        k1_lbl = "ಸದಸ್ಯ 1 · ಅಂದಾಜು ಇಳುವರಿ"
        k2_lbl = "ಸದಸ್ಯ 2 · ಬೆಳೆ ಸೂಕ್ತತೆ"
        k3_lbl = "ಸದಸ್ಯ 3 · ಜಮೀನು ಗುಂಪು"
        guid_hdr = "ಸಂಯೋಜಿತ ಕೃಷಿ ಸಲಹೆಗಳು"
        disclaimer_txt = config.DISCLAIMER_KN
    else:
        snapshot = (
            f"<strong>Farm:</strong> {farm_id} &nbsp;|&nbsp; "
            f"<strong>State:</strong> {esc(cleaned.get('State'))} &nbsp;|&nbsp; "
            f"<strong>Planned Crop:</strong> {esc(cleaned.get('Crop'))} ({esc(cleaned.get('Season'))}, {int(round(float(cleaned.get('Crop_Year', 2016))))}) &nbsp;|&nbsp; "
            f"<strong>Area:</strong> {float(cleaned.get('Area', 0)):.1f} ha &nbsp;|&nbsp; "
            f"<strong>NPK:</strong> {float(cleaned.get('N', 0)):.0f}/{float(cleaned.get('P', 0)):.0f}/{float(cleaned.get('K', 0)):.0f} &nbsp;|&nbsp; "
            f"<strong>pH:</strong> {float(cleaned.get('ph', 0)):.2f} &nbsp;|&nbsp; "
            f"<strong>Temp:</strong> {float(cleaned.get('temperature', 0)):.1f} C &nbsp;|&nbsp; "
            f"<strong>Humidity:</strong> {float(cleaned.get('humidity', 0)):.1f}% &nbsp;|&nbsp; "
            f"<strong>Rain:</strong> {float(cleaned.get('rainfall', 0)):.1f} mm"
        )
        rpt_title = "KisanMitra — Integrated Farm Advisory Report"
        rpt_sub = "Integrated Crop Yield, Suitability & Agro-Climatic Advisory"
        gen_lbl = "Generated"
        k1_lbl = "Member 1 · Predicted Yield"
        k2_lbl = "Member 2 · Crop Suitability"
        k3_lbl = "Member 3 · Farm Profile Cluster"
        guid_hdr = "Synthesized Agronomic Guidance"
        disclaimer_txt = config.DISCLAIMER_EN

    return f"""
    <div style="font-family:'Nirmala UI','Tunga','Segoe UI',-apple-system,BlinkMacSystemFont,'Helvetica Neue',Arial,sans-serif;
                max-width:1060px;margin:10px auto;border:1px solid #E4E7E2;border-radius:12px;
                overflow:hidden;background:#FFFFFF;color:#111827;box-shadow:0 1px 3px rgba(15,23,42,0.06);">
      <div style="background:#163A2B;color:#FFFFFF;padding:18px 22px;display:flex;justify-content:space-between;align-items:flex-start;flex-wrap:wrap;gap:10px;">
        <div>
          <div style="font-size:20px;font-weight:700;letter-spacing:-0.01em;">{esc(rpt_title)}</div>
          <div style="font-size:13px;color:#CFE0D7;margin-top:3px;">{esc(rpt_sub)}</div>
          <div style="margin-top:10px;display:inline-block;background:{advisory['risk_bg']};color:{advisory['risk_color']};
                      padding:4px 12px;border-radius:999px;font-weight:700;font-size:12px;">
            {esc(advisory['risk_badge'])}
          </div>
        </div>
        <div style="font-size:12px;color:#CFE0D7;">{esc(gen_lbl)}: {esc(advisory['generated_at'])}</div>
      </div>

      <div style="padding:18px 22px;">
        <div style="background:#F6F7F4;border:1px solid #E4E7E2;border-radius:8px;padding:10px 14px;font-size:12.5px;color:#374151;line-height:1.5;">
          {snapshot}
        </div>

        {ood_html}

        <div style="display:flex;gap:14px;flex-wrap:wrap;margin:14px 0;">
          <div style="flex:1;min-width:220px;background:#FFFFFF;border:1px solid #E4E7E2;border-top:3px solid #163A2B;border-radius:10px;padding:14px;">
            <div style="font-size:11.5px;color:#5B6470;font-weight:600;text-transform:uppercase;letter-spacing:0.04em;">{esc(k1_lbl)}</div>
            <div style="font-size:24px;font-weight:700;color:#111827;margin:6px 0 4px;font-variant-numeric:tabular-nums;">{m1_val}</div>
            <div style="font-size:12px;color:#5B6470;">{m1_range}</div>
            <div style="font-size:11.5px;color:#5B6470;margin-top:2px;">{m1_bench}</div>
          </div>

          <div style="flex:1;min-width:220px;background:#FFFFFF;border:1px solid #E4E7E2;border-top:3px solid #2E6F54;border-radius:10px;padding:14px;">
            <div style="font-size:11.5px;color:#5B6470;font-weight:600;text-transform:uppercase;letter-spacing:0.04em;">{esc(k2_lbl)}</div>
            <div style="font-size:24px;font-weight:700;color:#111827;margin:6px 0 4px;">{m2_val}</div>
            <div style="font-size:12px;color:#5B6470;">{esc(m2_sub)}</div>
          </div>

          <div style="flex:1;min-width:220px;background:#FFFFFF;border:1px solid #E4E7E2;border-top:3px solid #4A8F6D;border-radius:10px;padding:14px;">
            <div style="font-size:11.5px;color:#5B6470;font-weight:600;text-transform:uppercase;letter-spacing:0.04em;">{esc(k3_lbl)}</div>
            <div style="font-size:16px;font-weight:700;color:#111827;margin:8px 0 6px;line-height:1.3;">{m3_val}</div>
            <div style="font-size:12px;color:#5B6470;">{m3_sub}</div>
          </div>
        </div>

        {chart_html}

        <div style="background:#F6F7F4;border:1px solid #E4E7E2;border-radius:10px;padding:14px 18px;margin-top:12px;">
          <h4 style="color:#163A2B;margin:0 0 8px;font-size:14px;">{esc(guid_hdr)}</h4>
          <p style="margin:0 0 8px;font-size:13px;color:#374151;">{esc(advisory['summary'])}</p>
          <ul style="margin:0 0 4px 18px;font-size:13px;color:#111827;line-height:1.5;">{action_items}</ul>
        </div>

        <div style="margin-top:14px;padding:11px 14px;background:#F3F4F6;border:1px solid #E5E7EB;border-radius:8px;font-size:11.5px;color:#5B6470;line-height:1.45;">
          {esc(disclaimer_txt)}
        </div>
      </div>
    </div>
    """


def build_standalone_html_document(
    result: dict[str, Any],
    advisory: dict[str, Any],
    inputs: dict[str, Any],
    fig: plt.Figure | None = None,
    lang: str = "en",
) -> str:
    """Wrap rendered advisory card in a complete offline HTML5 document."""
    lang_code = _norm_lang(lang or advisory.get("lang"))
    body = render_advisory_html(result, advisory, inputs, fig=fig, include_chart=True, lang=lang_code)
    doc_title = "ಕಿಸಾನ್‌ಮಿತ್ರ ಕೃಷಿ ಸಲಹಾ ವರದಿ" if lang_code == "kn" else "KisanMitra Advisory Report"
    return f"""<!DOCTYPE html>
<html lang="{lang_code}">
<head>
  <meta charset="utf-8"/>
  <meta name="viewport" content="width=device-width, initial-scale=1.0"/>
  <title>{doc_title}</title>
</head>
<body style="background:#F6F7F4;margin:16px;padding:0;">
  {body}
</body>
</html>
"""


def export_html_report(
    result: dict[str, Any],
    advisory: dict[str, Any],
    inputs: dict[str, Any],
    output_path: str | Path,
    fig: plt.Figure | None = None,
    lang: str = "en",
) -> Path:
    """Write a standalone English or Kannada HTML advisory report to disk."""
    out = Path(output_path)
    out.parent.mkdir(parents=True, exist_ok=True)
    full_doc = build_standalone_html_document(result, advisory, inputs, fig=fig, lang=lang)
    out.write_text(full_doc, encoding="utf-8")
    return out
