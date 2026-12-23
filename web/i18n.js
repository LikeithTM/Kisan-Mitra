/* KisanMitra — Offline Bilingual Translation Module (English & Kannada)
 * Zero external dependencies. Loaded before sim3d.js and app.js.
 */

(function () {
  "use strict";

  const STORAGE_KEY = "kisanmitra-lang";

  const DICT = {
    en: {
      // Splash
      "splash.title": "Happy Farmers Day",
      "splash.sub": "Celebrating the hands that feed us • KisanMitra",
      "splash.hint": "Click anywhere to continue",

      // Topbar
      "brand.name": "KisanMitra",
      "brand.subtitle": "Integrated Crop Yield, Suitability & Agro-Climatic Advisory",
      "nav.advisory": "Farm Advisory",
      "nav.simulation": "Simulation Mode",
      "nav.whatif": "What-If Explorer",
      "nav.batch": "Unseen Batch",
      "nav.transparency": "Transparency & Ethics",
      "health.loading": "Loading models…",
      "health.ready": "{active}/{total} Models Ready",
      "health.error": "API Error",
      "theme.light": "Light Theme",
      "theme.dark": "Dark Theme",
      "topbar.api_spec": "API Spec",

      // Tab 1: Farm Advisory
      "adv.inputs_title": "Farm Inputs",
      "adv.inputs_sub": "Unified parameters mapped across all 3 saved pipelines.",
      "adv.presets_label": "Live Demo Presets",
      "adv.preset.karnataka_rice": "Karnataka Rice (Representative)",
      "adv.preset.coconut_unit_check": "Coconut (nuts/ha Unit Check)",
      "adv.preset.extreme_ood": "Extreme OOD Stress Test",
      "adv.preset_hint.normal": "NORMAL",
      "adv.preset_hint.nuts": "nuts/ha",
      "adv.preset_hint.ood": "HIGH OOD",
      "adv.section.m1": "Cultivation & Yield",
      "adv.section.m23": "Soil & Climate Profile",
      "tag.m1": "Member 1",
      "tag.m23": "Members 2 & 3",

      // Form fields
      "field.state": "State",
      "field.crop": "Planned Crop",
      "field.season": "Season",
      "field.year": "Crop Year",
      "field.area": "Area (ha)",
      "field.annual_rain": "Annual Rain (mm)",
      "field.annual_rain_full": "Annual Rainfall (mm)",
      "field.fertilizer": "Fertilizer (kg/ha)",
      "field.pesticide": "Pesticide (kg/ha)",
      "field.N": "Nitrogen N (mg/kg)",
      "field.P": "Phosphorus P (mg/kg)",
      "field.K": "Potassium K (mg/kg)",
      "field.N_short": "Nitrogen N",
      "field.P_short": "Phosphorus P",
      "field.K_short": "Potassium K",
      "field.ph": "Soil pH",
      "field.temp": "Temperature (C)",
      "field.humidity": "Humidity (%)",
      "field.rainfall": "Seasonal Rainfall (mm)",

      // Buttons
      "btn.run_predict": "Run Advisory Analysis",
      "btn.running": "Running…",
      "btn.reset": "Reset Defaults",
      "btn.download_html": "Download HTML Report",
      "btn.download_html_full": "Download HTML Advisory Report",
      "btn.generating": "Generating…",
      "btn.view_details": "View details",
      "btn.view_details_n": "View details ({n})",
      "btn.hide_details": "Hide details",
      "leaf.analyzing": "Analyzing...",
      "leaf.pillars": "Yield • Crop • Cluster",

      // OOD & KPIs
      "ood.ready": "Ready to evaluate farm profile.",
      "ood.normal_summary": "All submitted inputs fall within historical training bounds.",
      "ood.caution_summary": "Caution: {n} temporal/tail notice(s). Treat forecasts as indicative planning ranges.",
      "ood.high_summary": "Out-of-distribution alert: {n} hard flag(s) detected. Verify with local KVK before acting.",
      "kpi.m1.eyebrow": "Member 1 · Predicted Yield",
      "kpi.m2.eyebrow": "Member 2 · Crop Suitability",
      "kpi.m3.eyebrow": "Member 3 · Farm Profile Cluster",
      "kpi.m2.sim_eyebrow": "Member 2 • Recommended Crop to Grow",
      "kpi.range": "Expected range: {range}",
      "kpi.range_short": "Range: {lo} – {hi} {unit}",
      "kpi.model": "Model: —",
      "kpi.median": "Median: {val}",
      "kpi.conf": "Confidence: {val}%",
      "kpi.top_conf": "Top confidence: {val}%",
      "kpi.sim_conf": "Suitability confidence: {val}%",
      "kpi.runner_up": "Runner-up: {val}",
      "kpi.share": "Cluster share: {pct}% ({size} farms)",
      "kpi.peer_avg": "Peer avg yield: {val} t/ha",
      "kpi.peer_unmapped": "Peer avg yield: Not mapped (orchard crops)",
      "match.yes": "Matches Planned Crop",
      "match.no": "Alternative Suggested",
      "match.no_sim": "Alternative Recommended",

      // Charts & Guidance
      "chart.top3.title": "Top-3 Crop Class Probabilities",
      "chart.top3.sub": "Member 2 calibrated probability distribution",
      "chart.peer.title": "Your Farm vs. Cluster Peer Average",
      "chart.peer.sub": "Ratio to assigned cluster mean (dashed line = 100%)",
      "chart.peer.legend_ok": "Within 25%",
      "chart.peer.legend_dev": "≥25% shift",
      "guidance.title": "Synthesized Agronomic Guidance",
      "guidance.sub": "Combines yield benchmark, crop suitability, soil/weather checks, and peer cluster deviation.",
      "guidance.sim_sub": "Simulation advisory combining yield forecast, crop suitability, and cluster benchmark.",
      "risk.low": "LOW RISK",

      // Simulation Mode
      "sim.pill.plant": "Plant",
      "sim.pill.soil": "Soil",
      "sim.pill.sun": "Sun",
      "sim.pill.clouds": "Clouds",
      "sim.audio.off": "Thunder Audio: Off",
      "sim.audio.on": "Thunder Audio: On",
      "sim.audio.title": "Toggle procedural Web Audio thunder sound",
      "sim.reset_cam": "Reset View",
      "sim.fullscreen": "Fullscreen",
      "sim.exit_fullscreen": "Exit Fullscreen",
      "sim.hint": "Drag to orbit • Scroll to zoom • Click Plant, Soil, Sun, or Clouds",
      "sim.weather.sunny": "Sunny",
      "sim.weather.hot_sunny": "Hot & Sunny",
      "sim.weather.light": "Light Showers",
      "sim.weather.heavy": "Heavy Rain",
      "sim.weather.storm": "Thunderstorm",
      "sim.hover.plant": "Click Crops — Select Plant Type",
      "sim.hover.soil": "Click Soil — Cultivation & Soil Inputs",
      "sim.hover.sun": "Click Sun — Set Temperature",
      "sim.hover.clouds": "Click Clouds — Rainfall & Season",
      "sim.pop.plant.eyebrow": "3D Plant Element",
      "sim.pop.plant.title": "Select Plant Type",
      "sim.pop.plant.silhouette": "3D Silhouette:",
      "sim.pop.plant.note": "Synced automatically with the Planned Crop field inside the Soil popover.",
      "sim.pop.soil.eyebrow": "3D Soil Island",
      "sim.pop.soil.title": "Cultivation & Soil Inputs",
      "sim.pop.soil.chem": "Soil Chemistry (N, P, K, pH)",
      "sim.pop.sun.eyebrow": "3D Sun Element",
      "sim.pop.sun.title": "Temperature Settings",
      "sim.pop.sun.note": "Sun hue shifts live from cool pale gold (<20 C) to warm yellow (20–32 C) and amber-orange (>32 C).",
      "sim.pop.sun.cool": "Cool (<20 C) · {val} C",
      "sim.pop.sun.opt": "Optimal (20–32 C) · {val} C",
      "sim.pop.sun.heat": "Heat Stress (>32 C) · {val} C",
      "sim.pop.clouds.eyebrow": "3D Clouds & Rain",
      "sim.pop.clouds.title": "Rainfall & Season",
      "sim.pop.clouds.note": "Mapped seasonal soil rainfall: ~{val} mm (used by Members 2 & 3).",
      "sim.chip.crop": "Crop",
      "sim.chip.state": "State",
      "sim.chip.temp": "Temp",
      "sim.chip.rain": "Rain",
      "sim.chip.season": "Season",
      "sim.btn.calc": "Calculate Now",
      "sim.btn.calculating": "Calculating…",
      "sim.ood.done": "Simulation complete.",
      "sim.fs.title": "Simulation Prediction",
      "sim.fs.view_full": "View Full Analytics",
      "sim.fs.close": "Close",

      // Tab 2: What-If Explorer
      "wi.title": "What-If Sensitivity Explorer",
      "wi.sub": "Sweep any numeric parameter using the active farm profile from Farm Advisory.",
      "wi.param": "Parameter",
      "wi.points": "Points",
      "wi.run": "Run Sensitivity Sweep",
      "wi.running": "Sweeping…",
      "wi.active_farm": "Active Farm:",
      "wi.minmax": "Yield Min / Max",
      "wi.spread": "Total Yield Spread",
      "wi.crop_shifts": "Crop Transitions",
      "wi.cluster_shifts": "Cluster Transitions",
      "wi.chart_title": "Predicted Yield Sensitivity Curve",
      "wi.chart_title_feat": "Predicted Yield Sensitivity — {label}",
      "wi.chart_sub": "Hover any point along the curve for exact yield, suitability pick, and cluster assignment.",
      "wi.bounds": "Bounds: {lo} – {hi} {unit}",
      "wi.table_title": "Sweep Point Breakdown",
      "wi.th.feat": "Feature Value",
      "wi.th.yield": "Predicted Yield",
      "wi.th.crop": "Recommended Crop",
      "wi.th.conf": "Confidence",
      "wi.th.cluster": "Cluster",
      "wi.th.ood": "OOD Status",
      "wi.current": "Current ({val})",

      // Tab 3: Unseen Batch
      "batch.title": "Unseen Batch Evaluation",
      "batch.sub": "Evaluate the held-out 26-farm benchmark or upload your own CSV for live judge testing.",
      "batch.run_default": "Run Held-Out 26-Farm Test Set",
      "batch.evaluating": "Evaluating…",
      "batch.download_csv": "Download Predictions CSV",
      "batch.drop_title": "Drag & drop a CSV file here",
      "batch.drop_or": "or",
      "batch.drop_browse": "browse your computer",
      "batch.drop_note": "Accepts farm feature CSVs (up to 500 rows). Missing fields are safely imputed with training medians.",
      "batch.kpi.total": "Total Farms",
      "batch.kpi.normal": "Normal",
      "batch.kpi.caution": "Caution",
      "batch.kpi.ood": "High OOD",
      "batch.dist.ood_title": "Reliability Tier Breakdown",
      "batch.dist.none": "No batch executed yet.",
      "batch.dist.cluster_title": "Cluster Distribution (Member 3)",
      "batch.dist.cluster_sub": "Farm peer-group counts across the evaluated batch",
      "batch.table_title": "Row-Level Predictions",
      "batch.search_ph": "Search Farm ID, state, crop…",
      "batch.filter.all": "All Statuses",
      "batch.th.id": "Farm ID",
      "batch.th.state": "State",
      "batch.th.planned": "Planned Crop",
      "batch.th.year": "Year",
      "batch.th.yield": "Predicted Yield",
      "batch.th.rec": "Recommended Crop",
      "batch.th.conf": "Conf.",
      "batch.th.cluster": "Cluster",
      "batch.th.ood": "OOD Status",
      "batch.th.notes": "Notes / Flags",
      "batch.empty": "No matching farms found.",

      // Tab 4: Transparency & Ethics
      "eth.title": "Model Transparency, Data Forensics & Responsible AI",
      "eth.sub": "All metrics below are loaded dynamically from saved evaluation JSON artifacts (artifacts/m*_metrics.json). Member 4 never retrains any model.",
      "eth.clusters_title": "Cluster Peer Profiles (Member 3 · KMeans K=7)",
      "eth.clusters_sub": "Centroid averages in original feature units; Coconut (nuts/ha) is excluded from tonnes/ha peer yield averages.",
      "eth.th.id": "ID",
      "eth.th.name": "Profile Name",
      "eth.th.size": "Size (%)",
      "eth.th.dom": "Dominant Crops",
      "eth.th.peer_yield": "Peer Avg Yield (t/ha)",
      "eth.audit_title": "5-Dataset Feasibility & Forensics Audit",
      "eth.audit_sub": "Summary of all workspace files evaluated prior to modeling",
      "eth.th.file": "Dataset File",
      "eth.th.shape": "Shape",
      "eth.th.decision": "Decision",
      "eth.th.evidence": "Audit Evidence",
      "eth.m1_tag": "Member 1 · Supervised Regression",
      "eth.m2_tag": "Member 2 · Tabular Classification",
      "eth.m3_tag": "Member 3 · Unsupervised Clustering",
      "eth.safeguards": "Safeguards:",
      "eth.caveat": "Caveat:",
      "eth.why_km": "Why KMeans over DBSCAN?",
      "eth.label_excluded": "No (strictly excluded)",
    },

    kn: {
      // Splash
      "splash.title": "ರೈತರ ದಿನಾಚರಣೆಯ ಶುಭಾಶಯಗಳು",
      "splash.sub": "ನಮಗೆ ಅನ್ನ ನೀಡುವ ರೈತರಿಗೆ ಗೌರವ • ಕಿಸಾನ್‌ಮಿತ್ರ",
      "splash.hint": "ಮುಂದುವರಿಯಲು ಎಲ್ಲಿಯಾದರೂ ಕ್ಲಿಕ್ ಮಾಡಿ",

      // Topbar
      "brand.name": "ಕಿಸಾನ್‌ಮಿತ್ರ",
      "brand.subtitle": "ಸಮಗ್ರ ಬೆಳೆ ಇಳುವರಿ, ಸೂಕ್ತತೆ ಮತ್ತು ಕೃಷಿ-ಹವಾಮಾನ ಸಲಹೆ",
      "nav.advisory": "ಕೃಷಿ ಸಲಹೆ",
      "nav.simulation": "3D ಅನುಕರಣೆ",
      "nav.whatif": "ಬದಲಾವಣೆ ವಿಶ್ಲೇಷಣೆ",
      "nav.batch": "ಬ್ಯಾಚ್ ಮೌಲ್ಯಮಾಪನ",
      "nav.transparency": "ಪಾರದರ್ಶಕತೆ ಮತ್ತು ನೀತಿ",
      "health.loading": "ಮಾದರಿಗಳು ಲೋಡ್ ಆಗುತ್ತಿವೆ…",
      "health.ready": "{active}/{total} ಮಾದರಿಗಳು ಸಿದ್ಧ",
      "health.error": "API ದೋಷ",
      "theme.light": "ಬೆಳಕಿನ ಥೀಮ್",
      "theme.dark": "ಕತ್ತಲೆ ಥೀಮ್",
      "topbar.api_spec": "API ವಿವರ",

      // Tab 1: Farm Advisory
      "adv.inputs_title": "ಜಮೀನಿನ ವಿವರಗಳು",
      "adv.inputs_sub": "ಎಲ್ಲಾ 3 ಉಳಿಸಿದ ಮಾದರಿಗಳಿಗೆ ಒಂದೇ ರೀತಿಯ ನಮೂದುಗಳು.",
      "adv.presets_label": "ಲೈವ್ ಡೆಮೊ ಉದಾಹರಣೆಗಳು",
      "adv.preset.karnataka_rice": "ಕರ್ನಾಟಕ ಭತ್ತ (ಪ್ರಾತಿನಿಧಿಕ)",
      "adv.preset.coconut_unit_check": "ತೆಂಗಿನಕಾಯಿ (nuts/ha ಘಟಕ ಪರಿಶೀಲನೆ)",
      "adv.preset.extreme_ood": "ಅತಿರೇಕ OOD ಒತ್ತಡ ಪರೀಕ್ಷೆ",
      "adv.preset_hint.normal": "ಸಾಮಾನ್ಯ",
      "adv.preset_hint.nuts": "nuts/ha",
      "adv.preset_hint.ood": "ಹೆಚ್ಚು OOD",
      "adv.section.m1": "ಬೇಸಾಯ ಮತ್ತು ಇಳುವರಿ",
      "adv.section.m23": "ಮಣ್ಣು ಮತ್ತು ಹವಾಮಾನ ವಿವರ",
      "tag.m1": "ಸದಸ್ಯ 1",
      "tag.m23": "ಸದಸ್ಯರು 2 & 3",

      // Form fields
      "field.state": "ರಾಜ್ಯ",
      "field.crop": "ಯೋಜಿತ ಬೆಳೆ",
      "field.season": "ಋತು",
      "field.year": "ಬೆಳೆ ವರ್ಷ",
      "field.area": "ವಿಸ್ತೀರ್ಣ (ಹೆಕ್ಟೇರ್)",
      "field.annual_rain": "ವಾರ್ಷಿಕ ಮಳೆ (mm)",
      "field.annual_rain_full": "ವಾರ್ಷಿಕ ಮಳೆ (mm)",
      "field.fertilizer": "ಗೊಬ್ಬರ (kg/ha)",
      "field.pesticide": "ಕೀಟನಾಶಕ (kg/ha)",
      "field.N": "ಸಾರಜನಕ N (mg/kg)",
      "field.P": "ರಂಜಕ P (mg/kg)",
      "field.K": "ಪೊಟ್ಯಾಸಿಯಮ್ K (mg/kg)",
      "field.N_short": "ಸಾರಜನಕ N",
      "field.P_short": "ರಂಜಕ P",
      "field.K_short": "ಪೊಟ್ಯಾಸಿಯಮ್ K",
      "field.ph": "ಮಣ್ಣಿನ pH",
      "field.temp": "ತಾಪಮಾನ (C)",
      "field.humidity": "ತೇವಾಂಶ (%)",
      "field.rainfall": "ಋತುವಿನ ಮಳೆ (mm)",

      // Buttons
      "btn.run_predict": "ಸಲಹಾ ವಿಶ್ಲೇಷಣೆ ನಡೆಸಿ",
      "btn.running": "ವಿಶ್ಲೇಷಿಸಲಾಗುತ್ತಿದೆ…",
      "btn.reset": "ಪೂರ್ವನಿಗದಿಗೆ ಮರುಹೊಂದಿಸಿ",
      "btn.download_html": "HTML ವರದಿ ಡೌನ್‌ಲೋಡ್",
      "btn.download_html_full": "HTML ಸಲಹಾ ವರದಿ ಡೌನ್‌ಲೋಡ್",
      "btn.generating": "ರಚಿಸಲಾಗುತ್ತಿದೆ…",
      "btn.view_details": "ವಿವರಗಳನ್ನು ನೋಡಿ",
      "btn.view_details_n": "ವಿವರಗಳನ್ನು ನೋಡಿ ({n})",
      "btn.hide_details": "ವಿವರಗಳನ್ನು ಮರೆಮಾಡಿ",
      "leaf.analyzing": "ವಿಶ್ಲೇಷಿಸಲಾಗುತ್ತಿದೆ...",
      "leaf.pillars": "ಇಳುವರಿ • ಬೆಳೆ • ಗುಂಪು",

      // OOD & KPIs
      "ood.ready": "ಜಮೀನಿನ ವಿವರವನ್ನು ಮೌಲ್ಯಮಾಪನ ಮಾಡಲು ಸಿದ್ಧ.",
      "ood.normal_summary": "ನಮೂದಿಸಿದ ಎಲ್ಲಾ ಮೌಲ್ಯಗಳು ಐತಿಹಾಸಿಕ ತರಬೇತಿ ವ್ಯಾಪ್ತಿಯಲ್ಲಿವೆ.",
      "ood.caution_summary": "ಎಚ್ಚರಿಕೆ: {n} ಅವಧಿ/ಗಡಿ ಸೂಚನೆ(ಗಳು) ಕಂಡುಬಂದಿವೆ. ಅಂದಾಜುಗಳನ್ನು ಸೂಚಕ ಯೋಜನಾ ವ್ಯಾಪ್ತಿಯಾಗಿ ಪರಿಗಣಿಸಿ.",
      "ood.high_summary": "OOD ಎಚ್ಚರಿಕೆ: {n} ಗಂಭೀರ ವ್ಯತ್ಯಾಸಗಳು ಕಂಡುಬಂದಿವೆ. ಕ್ರಮ ತೆಗೆದುಕೊಳ್ಳುವ ಮೊದಲು KVK ಅನ್ನು ಸಂಪರ್ಕಿಸಿ.",
      "kpi.m1.eyebrow": "ಸದಸ್ಯ 1 · ಅಂದಾಜು ಇಳುವರಿ",
      "kpi.m2.eyebrow": "ಸದಸ್ಯ 2 · ಬೆಳೆ ಸೂಕ್ತತೆ",
      "kpi.m3.eyebrow": "ಸದಸ್ಯ 3 · ಜಮೀನು ಗುಂಪು",
      "kpi.m2.sim_eyebrow": "ಸದಸ್ಯ 2 • ಬೆಳೆಯಲು ಶಿಫಾರಸು ಮಾಡಿದ ಬೆಳೆ",
      "kpi.range": "ನಿರೀಕ್ಷಿತ ವ್ಯಾಪ್ತಿ: {range}",
      "kpi.range_short": "ವ್ಯಾಪ್ತಿ: {lo} – {hi} {unit}",
      "kpi.model": "ಮಾದರಿ: —",
      "kpi.median": "ಮಧ್ಯಮ: {val}",
      "kpi.conf": "ವಿಶ್ವಾಸ: {val}%",
      "kpi.top_conf": "ಅಗ್ರ ವಿಶ್ವಾಸ: {val}%",
      "kpi.sim_conf": "ಸೂಕ್ತತೆಯ ವಿಶ್ವಾಸ: {val}%",
      "kpi.runner_up": "ಎರಡನೇ ಆಯ್ಕೆ: {val}",
      "kpi.share": "ಗುಂಪಿನ ಪಾಲು: {pct}% ({size} ಜಮೀನುಗಳು)",
      "kpi.peer_avg": "ಸಮಾನ ಗುಂಪಿನ ಸರಾಸರಿ: {val} t/ha",
      "kpi.peer_unmapped": "ಸಮಾನ ಗುಂಪಿನ ಸರಾಸರಿ: ಲಭ್ಯವಿಲ್ಲ (ತೋಟಗಾರಿಕೆ ಬೆಳೆಗಳು)",
      "match.yes": "ಯೋಜಿತ ಬೆಳೆಗೆ ಹೊಂದಿಕೆಯಾಗುತ್ತದೆ",
      "match.no": "ಪರ್ಯಾಯ ಬೆಳೆ ಶಿಫಾರಸು",
      "match.no_sim": "ಪರ್ಯಾಯ ಬೆಳೆ ಶಿಫಾರಸು ಮಾಡಲಾಗಿದೆ",

      // Charts & Guidance
      "chart.top3.title": "ಅಗ್ರ-3 ಬೆಳೆಗಳ ಸಂಭವನೀಯತೆ",
      "chart.top3.sub": "ಸದಸ್ಯ 2 ಮಾದರಿಯ ವಿಶ್ವಾಸಾರ್ಹತಾ ಹಂಚಿಕೆ",
      "chart.peer.title": "ನಿಮ್ಮ ಜಮೀನು vs ಗುಂಪಿನ ಸರಾಸರಿ",
      "chart.peer.sub": "ನಿಯೋಜಿತ ಗುಂಪಿನ ಸರಾಸರಿಯ ಅನುಪಾತ (ಚುಕ್ಕೆ ಗೆರೆ = 100%)",
      "chart.peer.legend_ok": "25% ಒಳಗೆ",
      "chart.peer.legend_dev": "≥25% ವ್ಯತ್ಯಾಸ",
      "guidance.title": "ಸಂಯೋಜಿತ ಕೃಷಿ ಸಲಹೆಗಳು",
      "guidance.sub": "ಇಳುವರಿ ಮಾನದಂಡ, ಬೆಳೆ ಸೂಕ್ತತೆ, ಮಣ್ಣು/ಹವಾಮಾನ ಪರೀಕ್ಷೆ ಮತ್ತು ಗುಂಪಿನ ವ್ಯತ್ಯಾಸಗಳ ಸಾರಾಂಶ.",
      "guidance.sim_sub": "ಇಳುವರಿ ಅಂದಾಜು, ಬೆಳೆ ಸೂಕ್ತತೆ ಮತ್ತು ಗುಂಪಿನ ಮಾನದಂಡದ 3D ಅನುಕರಣಾ ಸಲಹೆ.",
      "risk.low": "ಕಡಿಮೆ ಅಪಾಯ",

      // Simulation Mode
      "sim.pill.plant": "ಬೆಳೆ",
      "sim.pill.soil": "ಮಣ್ಣು",
      "sim.pill.sun": "ಸೂರ್ಯ",
      "sim.pill.clouds": "ಮೋಡಗಳು",
      "sim.audio.off": "ಗುಡುಗು ಶಬ್ದ: ಆಫ್",
      "sim.audio.on": "ಗುಡುಗು ಶಬ್ದ: ಆನ್",
      "sim.audio.title": "ಗುಡುಗು ಶಬ್ದವನ್ನು ಆನ್/ಆಫ್ ಮಾಡಿ",
      "sim.reset_cam": "ದೃಶ್ಯ ಮರುಹೊಂದಿಸಿ",
      "sim.fullscreen": "ಪೂರ್ಣ ಪರದೆ",
      "sim.exit_fullscreen": "ಪೂರ್ಣ ಪರದೆಯಿಂದ ಹೊರಗೆ",
      "sim.hint": "ತಿರುಗಿಸಲು ಎಳೆಯಿರಿ • ಜೂಮ್ ಮಾಡಲು ಸ್ಕ್ರಾಲ್ ಮಾಡಿ • ಬೆಳೆ, ಮಣ್ಣು, ಸೂರ್ಯ ಅಥವಾ ಮೋಡಗಳ ಮೇಲೆ ಕ್ಲಿಕ್ ಮಾಡಿ",
      "sim.weather.sunny": "ಬಿಸಿಲು",
      "sim.weather.hot_sunny": "ಅತಿಯಾದ ಬಿಸಿಲು",
      "sim.weather.light": "ಸಣ್ಣ ಮಳೆ",
      "sim.weather.heavy": "ಭಾರಿ ಮಳೆ",
      "sim.weather.storm": "ಗುಡುಗು ಸಹಿತ ಮಳೆ",
      "sim.hover.plant": "ಬೆಳೆಗಳ ಮೇಲೆ ಕ್ಲಿಕ್ ಮಾಡಿ — ಬೆಳೆ ಪ್ರಕಾರ ಆಯ್ಕೆಮಾಡಿ",
      "sim.hover.soil": "ಮಣ್ಣಿನ ಮೇಲೆ ಕ್ಲಿಕ್ ಮಾಡಿ — ಬೇಸಾಯ ಮತ್ತು ಮಣ್ಣು ವಿವರ",
      "sim.hover.sun": "ಸೂರ್ಯನ ಮೇಲೆ ಕ್ಲಿಕ್ ಮಾಡಿ — ತಾಪಮಾನ ಹೊಂದಿಸಿ",
      "sim.hover.clouds": "ಮೋಡಗಳ ಮೇಲೆ ಕ್ಲಿಕ್ ಮಾಡಿ — ಮಳೆ ಮತ್ತು ಋತು",
      "sim.pop.plant.eyebrow": "3D ಸಸ್ಯ ಅಂಶ",
      "sim.pop.plant.title": "ಬೆಳೆ ಪ್ರಕಾರ ಆಯ್ಕೆಮಾಡಿ",
      "sim.pop.plant.silhouette": "3D ಆಕಾರ:",
      "sim.pop.plant.note": "ಮಣ್ಣು ಪಾಪ್‌ಓವರ್‌ನ ಯೋಜಿತ ಬೆಳೆ ಕ್ಷೇತ್ರದೊಂದಿಗೆ ಸ್ವಯಂಚಾಲಿತವಾಗಿ ಹೊಂದಾಣಿಕೆಯಾಗುತ್ತದೆ.",
      "sim.pop.soil.eyebrow": "3D ಮಣ್ಣು ಕ್ಷೇತ್ರ",
      "sim.pop.soil.title": "ಬೇಸಾಯ ಮತ್ತು ಮಣ್ಣು ವಿವರಗಳು",
      "sim.pop.soil.chem": "ಮಣ್ಣಿನ ರಾಸಾಯನಿಕತೆ (N, P, K, pH)",
      "sim.pop.sun.eyebrow": "3D ಸೂರ್ಯ ಅಂಶ",
      "sim.pop.sun.title": "ತಾಪಮಾನ ಸೆಟ್ಟಿಂಗ್‌ಗಳು",
      "sim.pop.sun.note": "ತಾಪಮಾನಕ್ಕೆ ತಕ್ಕಂತೆ ಸೂರ್ಯನ ಬಣ್ಣ ತಂಪು ಚಿನ್ನ (<20 C), ಹಳದಿ (20–32 C), ಮತ್ತು ಕಿತ್ತಳೆ (>32 C) ಆಗಿ ಬದಲಾಗುತ್ತದೆ.",
      "sim.pop.sun.cool": "ತಂಪು (<20 C) · {val} C",
      "sim.pop.sun.opt": "ಸೂಕ್ತ (20–32 C) · {val} C",
      "sim.pop.sun.heat": "ಉಷ್ಣ ಒತ್ತಡ (>32 C) · {val} C",
      "sim.pop.clouds.eyebrow": "3D ಮೋಡಗಳು ಮತ್ತು ಮಳೆ",
      "sim.pop.clouds.title": "ಮಳೆ ಮತ್ತು ಋತು",
      "sim.pop.clouds.note": "ಹೊಂದಾಣಿಕೆಯಾದ ಋತುವಿನ ಮಣ್ಣು ಮಳೆ: ~{val} mm (ಸದಸ್ಯರು 2 & 3 ಬಳಸುತ್ತಾರೆ).",
      "sim.chip.crop": "ಬೆಳೆ",
      "sim.chip.state": "ರಾಜ್ಯ",
      "sim.chip.temp": "ತಾಪಮಾನ",
      "sim.chip.rain": "ಮಳೆ",
      "sim.chip.season": "ಋತು",
      "sim.btn.calc": "ಈಗ ಲೆಕ್ಕ ಹಾಕಿ",
      "sim.btn.calculating": "ಲೆಕ್ಕ ಹಾಕಲಾಗುತ್ತಿದೆ…",
      "sim.ood.done": "ಅನುಕರಣೆ ಪೂರ್ಣಗೊಂಡಿದೆ.",
      "sim.fs.title": "ಅನುಕರಣೆ ಫಲಿತಾಂಶ",
      "sim.fs.view_full": "ಪೂರ್ಣ ವಿಶ್ಲೇಷಣೆ ನೋಡಿ",
      "sim.fs.close": "ಮುಚ್ಚಿ",

      // Tab 2: What-If Explorer
      "wi.title": "ಬದಲಾವಣೆ (What-If) ವಿಶ್ಲೇಷಕ",
      "wi.sub": "ಕೃಷಿ ಸಲಹೆ ಟ್ಯಾಬ್‌ನ ಸಕ್ರಿಯ ಜಮೀನಿನ ಮೇಲೆ ಯಾವುದೇ ಸಂಖ್ಯಾತ್ಮಕ ನಮೂದನ್ನು ಬದಲಾಯಿಸಿ ಪರೀಕ್ಷಿಸಿ.",
      "wi.param": "ನಿಯತಾಂಕ",
      "wi.points": "ಬಿಂದುಗಳು",
      "wi.run": "ವಿಶ್ಲೇಷಣೆ ನಡೆಸಿ",
      "wi.running": "ಪರೀಕ್ಷಿಸಲಾಗುತ್ತಿದೆ…",
      "wi.active_farm": "ಸಕ್ರಿಯ ಜಮೀನು:",
      "wi.minmax": "ಕನಿಷ್ಠ / ಗರಿಷ್ಠ ಇಳುವರಿ",
      "wi.spread": "ಒಟ್ಟು ಇಳುವರಿ ವ್ಯತ್ಯಾಸ",
      "wi.crop_shifts": "ಬೆಳೆ ಬದಲಾವಣೆಗಳು",
      "wi.cluster_shifts": "ಗುಂಪು ಬದಲಾವಣೆಗಳು",
      "wi.chart_title": "ಅಂದಾಜು ಇಳುವರಿ ಬದಲಾವಣೆ ರೇಖೆ",
      "wi.chart_title_feat": "ಅಂದಾಜು ಇಳುವರಿ ಬದಲಾವಣೆ — {label}",
      "wi.chart_sub": "ನಿಖರ ಇಳುವರಿ, ಬೆಳೆ ಮತ್ತು ಗುಂಪು ವಿವರಗಳಿಗಾಗಿ ರೇಖೆಯ ಯಾವುದೇ ಬಿಂದುವಿನ ಮೇಲೆ ಮೌಸ್ ಇರಿಸಿ.",
      "wi.bounds": "ವ್ಯಾಪ್ತಿ: {lo} – {hi} {unit}",
      "wi.table_title": "ಪ್ರತಿ ಬಿಂದುವಿನ ವಿವರಗಳು",
      "wi.th.feat": "ಮೌಲ್ಯ",
      "wi.th.yield": "ಅಂದಾಜು ಇಳುವರಿ",
      "wi.th.crop": "ಶಿಫಾರಸು ಬೆಳೆ",
      "wi.th.conf": "ವಿಶ್ವಾಸ",
      "wi.th.cluster": "ಗುಂಪು",
      "wi.th.ood": "OOD ಸ್ಥಿತಿ",
      "wi.current": "ಪ್ರಸ್ತುತ ({val})",

      // Tab 3: Unseen Batch
      "batch.title": "ಹೊಸ ಬ್ಯಾಚ್ ಮೌಲ್ಯಮಾಪನ",
      "batch.sub": "26 ಜಮೀನುಗಳ ಪರೀಕ್ಷಾ ಸೆಟ್‌ ಅನ್ನು ಮೌಲ್ಯಮಾಪನ ಮಾಡಿ ಅಥವಾ ನಿಮ್ಮ ಸ್ವಂತ CSV ಅಪ್‌ಲೋಡ್ ಮಾಡಿ.",
      "batch.run_default": "26-ಜಮೀನುಗಳ ಪರೀಕ್ಷಾ ಸೆಟ್ ನಡೆಸಿ",
      "batch.evaluating": "ಮೌಲ್ಯಮಾಪನ ನಡೆಯುತ್ತಿದೆ…",
      "batch.download_csv": "ಫಲಿತಾಂಶ CSV ಡೌನ್‌ಲೋಡ್",
      "batch.drop_title": "CSV ಫೈಲ್ ಅನ್ನು ಇಲ್ಲಿ ಎಳೆದು ಬಿಡಿ",
      "batch.drop_or": "ಅಥವಾ",
      "batch.drop_browse": "ಕಂಪ್ಯೂಟರ್‌ನಿಂದ ಆಯ್ಕೆಮಾಡಿ",
      "batch.drop_note": "ಗರಿಷ್ಠ 500 ಸಾಲುಗಳ CSV ಫೈಲ್ ಸ್ವೀಕರಿಸಲಾಗುತ್ತದೆ. ಖಾಲಿ ಮೌಲ್ಯಗಳನ್ನು ಮಧ್ಯಮ ಮೌಲ್ಯಗಳಿಂದ ತುಂಬಲಾಗುತ್ತದೆ.",
      "batch.kpi.total": "ಒಟ್ಟು ಜಮೀನುಗಳು",
      "batch.kpi.normal": "ಸಾಮಾನ್ಯ",
      "batch.kpi.caution": "ಎಚ್ಚರಿಕೆ",
      "batch.kpi.ood": "ಹೆಚ್ಚು OOD",
      "batch.dist.ood_title": "ವಿಶ್ವಾಸಾರ್ಹತಾ ಹಂತದ ವಿಭಜನೆ",
      "batch.dist.none": "ಇನ್ನೂ ಯಾವುದೇ ಬ್ಯಾಚ್ ಚಲಾಯಿಸಲಾಗಿಲ್ಲ.",
      "batch.dist.cluster_title": "ಗುಂಪು ಹಂಚಿಕೆ (ಸದಸ್ಯ 3)",
      "batch.dist.cluster_sub": "ಮೌಲ್ಯಮಾಪನ ಮಾಡಿದ ಬ್ಯಾಚ್‌ನಲ್ಲಿ ಪ್ರತಿ ಗುಂಪಿನ ಸಂಖ್ಯೆ",
      "batch.table_title": "ಜಮೀನು-ವಾರು ಫಲಿತಾಂಶಗಳು",
      "batch.search_ph": "ಜಮೀನು ID, ರಾಜ್ಯ, ಬೆಳೆ ಹುಡುಕಿ…",
      "batch.filter.all": "ಎಲ್ಲಾ ಸ್ಥಿತಿಗಳು",
      "batch.th.id": "ಜಮೀನು ID",
      "batch.th.state": "ರಾಜ್ಯ",
      "batch.th.planned": "ಯೋಜಿತ ಬೆಳೆ",
      "batch.th.year": "ವರ್ಷ",
      "batch.th.yield": "ಅಂದಾಜು ಇಳುವರಿ",
      "batch.th.rec": "ಶಿಫಾರಸು ಬೆಳೆ",
      "batch.th.conf": "ವಿಶ್ವಾಸ",
      "batch.th.cluster": "ಗುಂಪು",
      "batch.th.ood": "OOD ಸ್ಥಿತಿ",
      "batch.th.notes": "ಟಿಪ್ಪಣಿ / ಎಚ್ಚರಿಕೆಗಳು",
      "batch.empty": "ಹೊಂದಿಕೆಯಾಗುವ ಜಮೀನುಗಳು ಕಂಡುಬಂದಿಲ್ಲ.",

      // Tab 4: Transparency & Ethics
      "eth.title": "ಮಾದರಿ ಪಾರದರ್ಶಕತೆ, ಡೇಟಾ ಪರಿಶೀಲನೆ ಮತ್ತು ಜವಾಬ್ದಾರಿಯುತ AI",
      "eth.sub": "ಕೆಳಗಿನ ಎಲ್ಲಾ ಅಂಕಿಅಂಶಗಳನ್ನು ಉಳಿಸಿದ JSON ಫೈಲ್‌ಗಳಿಂದ (artifacts/m*_metrics.json) ನೇರವಾಗಿ ಲೋಡ್ ಮಾಡಲಾಗಿದೆ. ಸದಸ್ಯ 4 ಯಾವುದೇ ಮಾದರಿಯನ್ನು ಮರು-ತರಬೇತಿ ನೀಡುವುದಿಲ್ಲ.",
      "eth.clusters_title": "ಗುಂಪಿನ ವಿವರಗಳು (ಸದಸ್ಯ 3 · KMeans K=7)",
      "eth.clusters_sub": "ಮೂಲ ಘಟಕಗಳಲ್ಲಿ ಕೇಂದ್ರ ಸರಾಸರಿಗಳು; ತೆಂಗಿನಕಾಯಿ (nuts/ha) ಅನ್ನು tonnes/ha ಸರಾಸರಿಯಿಂದ ಹೊರಗಿಡಲಾಗಿದೆ.",
      "eth.th.id": "ID",
      "eth.th.name": "ಗುಂಪಿನ ಹೆಸರು",
      "eth.th.size": "ಗಾತ್ರ (%)",
      "eth.th.dom": "ಪ್ರಮುಖ ಬೆಳೆಗಳು",
      "eth.th.peer_yield": "ಸರಾಸರಿ ಇಳುವರಿ (t/ha)",
      "eth.audit_title": "5-ಡೇಟಾಸೆಟ್ ಅರ್ಹತಾ ಪರಿಶೀಲನೆ",
      "eth.audit_sub": "ಮಾದರಿ ತರಬೇತಿಗೆ ಮೊದಲು ಪರಿಶೀಲಿಸಲಾದ ಎಲ್ಲಾ ಫೈಲ್‌ಗಳ ಸಾರಾಂಶ",
      "eth.th.file": "ಡೇಟಾಸೆಟ್ ಫೈಲ್",
      "eth.th.shape": "ಗಾತ್ರ",
      "eth.th.decision": "ನಿರ್ಧಾರ",
      "eth.th.evidence": "ಪರಿಶೀಲನಾ ಸಾಕ್ಷ್ಯ",
      "eth.m1_tag": "ಸದಸ್ಯ 1 · ಮೇಲ್ವಿಚಾರಿತ ರಿಗ್ರೆಶನ್",
      "eth.m2_tag": "ಸದಸ್ಯ 2 · ಟ್ಯಾಬ್ಯುಲರ್ ವರ್ಗೀಕರಣ",
      "eth.m3_tag": "ಸದಸ್ಯ 3 · ಮೇಲ್ವಿಚಾರಣೆಯಿಲ್ಲದ ಗುಂಪೀಕರಣ",
      "eth.safeguards": "ಸುರಕ್ಷತಾ ಕ್ರಮಗಳು:",
      "eth.caveat": "ಗಮನಿಸಿ:",
      "eth.why_km": "DBSCAN ಬದಲು KMeans ಏಕೆ?",
      "eth.label_excluded": "ಇಲ್ಲ (ಸಂಪೂರ್ಣವಾಗಿ ಹೊರಗಿಡಲಾಗಿದೆ)",
    },
  };

  let currentLang = "en";
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === "kn" || saved === "en") currentLang = saved;
  } catch (_e) { /* ignore storage restrictions */ }

  function getLang() {
    return currentLang;
  }

  function setLang(lang) {
    currentLang = lang === "kn" ? "kn" : "en";
    try {
      localStorage.setItem(STORAGE_KEY, currentLang);
    } catch (_e) { /* ignore */ }
    document.documentElement.lang = currentLang;
    document.documentElement.setAttribute("data-lang", currentLang);
    return currentLang;
  }

  function t(key, params) {
    const table = DICT[currentLang] || DICT.en;
    let text = table[key] !== undefined ? table[key] : (DICT.en[key] !== undefined ? DICT.en[key] : key);
    if (params && typeof params === "object") {
      Object.keys(params).forEach((k) => {
        text = text.replace(new RegExp(`\\{${k}\\}`, "g"), String(params[k]));
      });
    }
    return text;
  }

  function applyDom(root) {
    const scope = root || document;
    scope.querySelectorAll("[data-i18n]").forEach((el) => {
      const k = el.getAttribute("data-i18n");
      if (k) el.textContent = t(k);
    });
    scope.querySelectorAll("[data-i18n-placeholder]").forEach((el) => {
      const k = el.getAttribute("data-i18n-placeholder");
      if (k) el.setAttribute("placeholder", t(k));
    });
    scope.querySelectorAll("[data-i18n-title]").forEach((el) => {
      const k = el.getAttribute("data-i18n-title");
      if (k) el.setAttribute("title", t(k));
    });
  }

  // Apply immediately on parse
  document.documentElement.lang = currentLang;
  document.documentElement.setAttribute("data-lang", currentLang);

  window.KisanI18n = {
    getLang,
    setLang,
    t,
    applyDom,
    DICT,
  };
})();
