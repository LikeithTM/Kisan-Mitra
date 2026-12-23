# Project 11 — KisanMitra (Crop Health & Agricultural Advisory Suite)

**Social Cause:** Farmer Support & Food Security  
**Architecture:** 4 independent Jupyter notebooks (Members 1–3 train and save scikit-learn Pipeline artifacts; Member 4 integrates them **without retraining**) plus a fast, **100% offline bilingual (English / Kannada) localhost web app** (FastAPI + vanilla HTML/CSS/JS + Three.js, zero CDNs).

---

## Screenshots

### Farm Advisory Dashboard (English & Kannada)
![Farm Advisory Dashboard — English Light Theme](docs/screenshots/01_advisory_en_light.png)

![Farm Advisory Dashboard — Kannada Light Theme](docs/screenshots/07_advisory_kn_light.png)

### Interactive 3D Simulation Mode (Fullscreen, Popovers & Real-Life Botanical Crops)
![3D Simulation Mode — Fullscreen with Plant Popover & Prediction Drawer (English)](docs/screenshots/02_sim_fullscreen_en.png)

![3D Simulation Mode — Fullscreen Kannada Dark Theme](docs/screenshots/06_sim_fullscreen_kn_dark.png)

| Potato (Compound Foliage & Lavender Blossoms) | Sunflower Field | Banana Plantation |
|:---:|:---:|:---:|
| ![3D Potato Field](docs/screenshots/03_sim_potato_3d.png) | ![3D Sunflower Field](docs/screenshots/04_sim_sunflower_3d.png) | ![3D Banana Plantation](docs/screenshots/05_sim_banana_3d.png) |

### Micro-Interactions & Celebratory Splash
| Sprouting Leaf Loader Animation | Bilingual "Happy Farmers Day" Intro Splash (Kannada, Dark Theme) |
|:---:|:---:|
| ![Sprouting Leaf Loader](docs/screenshots/08_leaf_loader_en.png) | ![Kannada Dark Theme Splash](docs/screenshots/09_splash_kn_dark.png) |

---

## 1. Quick Launch — Standalone Localhost Web App (Member 4)

From PowerShell or Windows Explorer inside `KisanMitra/`:

```powershell
python launch_app.py
```

Or simply double-click **`run_app.bat`**.

- Automatically picks the first free port in `8000–8010` and opens your default browser.
- Interactive OpenAPI Swagger specification is available at `http://127.0.0.1:<port>/docs`.
- **Zero CDN links, zero Node.js build step, 100% offline-capable.**

### Web App Features (5 Views + Bilingual + Light/Dark Themes)
1. **Farm Advisory** — Split workspace with 3 live-demo presets (*Karnataka Rice*, *Coconut `nuts/ha` Unit Check*, *Extreme OOD Stress Test*), 3-stage sprouting leaf loader animation, 3-pillar KPI row, calibrated OOD strip (`NORMAL` / `CAUTION` / `HIGH_OOD`), two custom inline SVG charts (Top-3 Crop Probabilities & Farm vs. Cluster Peer Average), synthesized English/Kannada guidance, and standalone HTML report download.
2. **Simulation Mode (3D)** — Interactive, weather-reactive Three.js agricultural world with unique procedural botanical 3D models for all 55+22 crops, branching alpha-cutout valley trees, clickable Plant/Soil/Sun/Clouds popovers, dynamic soil moisture, torrential rain & 3D lightning/thunder audio, **Fullscreen Mode**, and an in-fullscreen prediction overlay drawer.
3. **What-If Explorer** — Sweep any numeric feature across the active farm profile and inspect the inline SVG yield sensitivity curve plus crop/cluster transitions.
4. **Unseen Batch** — Evaluate the held-out 26-row `data/unseen_test_inputs.csv`, upload any custom CSV via drag-and-drop, filter by OOD tier, and export predictions CSV.
5. **Transparency & Ethics** — Live model metrics from `artifacts/m*_metrics.json`, Member 3 cluster profiles, 5-dataset forensics audit summary, and Responsible AI disclaimers.

---

## 2. Repository Structure

```text
KisanMitra/
├── app.py                                    # FastAPI backend serving JSON API & web/
├── launch_app.py                             # Auto-port localhost launcher + browser opener
├── run_app.bat                               # Windows one-click launcher
├── config.py                                 # Central paths, features, audit metadata & disclaimer
├── prepare_data.py                           # One-shot clean copy & unseen holdout generator
├── requirements.txt                          # Python 3.11 + Jupyter + FastAPI dependencies
├── DATASET_SELECTION.md                      # Audit of all 5 datasets + selection justification
├── README.md                                 # Project guide, launch instructions & rubric mapping
├── web/
│   ├── index.html                            # Offline 5-tab bilingual web UI (EN / Kannada)
│   ├── styles.css                            # Light/Dark themes, Gemini ambient background & animations
│   ├── app.js                                # Vanilla ES6 JS, fullscreen controller, leaf loader & SVG charts
│   ├── i18n.js                               # Offline English & Kannada translation dictionary
│   ├── crop_models3d.js                      # Procedural botanical 3D models (55 M1 + 22 M2 crops)
│   ├── sim3d.js                              # Weather-reactive Three.js 3D agricultural world
│   ├── vendor/three.min.js                   # Offline vendored Three.js r147
│   └── assets/crops/                         # 22 local botanical SVG crop illustrations + default.svg
├── docs/
│   └── screenshots/                          # Dashboard, 3D simulation, Kannada & animation screenshots
├── data/
│   ├── india_crop_yield.csv                  # 19,665 rows (M1 training/eval + M3 peer yield)
│   ├── crop_recommendation.csv               # 2,176 rows (M2 classification + M3 clustering)
│   └── unseen_test_inputs.csv                # 26 held-out rows (24 unseen + 2 OOD, NO targets)
├── src/
│   ├── __init__.py
│   ├── utils.py                              # Safe CSV/Excel loader, schema extractor, JSON sanitizer
│   ├── model_hub.py                          # Zero-retrain fault-tolerant loader & OOD validator
│   └── advisory_engine.py                    # English-only guidance synthesis, charts & HTML export
├── artifacts/
│   ├── m1_yield_pipeline.joblib              # Member 1 saved sklearn Pipeline
│   ├── m1_schema.json                        # Member 1 feature schema & crop/state medians
│   ├── m1_metrics.json                       # Member 1 CV & chronological test metrics
│   ├── m2_classifier_pipeline.joblib         # Member 2 saved sklearn Pipeline
│   ├── m2_schema.json                        # Member 2 feature schema
│   ├── m2_metrics.json                       # Member 2 CV, test metrics, confusion matrix summary
│   ├── m3_cluster_pipeline.joblib            # Member 3 saved sklearn Pipeline (StandardScaler + KMeans)
│   ├── m3_schema.json                        # Member 3 clustering feature schema
│   ├── m3_cluster_profiles.json              # Human-readable cluster profiles & peer yields
│   └── m3_metrics.json                       # Member 3 K-selection table, DBSCAN note, ARI/NMI
├── reports/
│   ├── demo_karnataka_rice_report.html       # English standalone demo report (NORMAL)
│   ├── demo_ood_edge_case_report.html        # English standalone demo report (HIGH_OOD)
│   └── batch_unseen_predictions.csv          # Batch predictions on all 26 held-out rows
├── 01_member1_crop_yield_prediction.ipynb    # Member 1: Crop Yield Regression
├── 02_member2_crop_classification.ipynb      # Member 2: Crop Suitability Classification
├── 03_member3_farm_clustering.ipynb          # Member 3: Farm Growing-Condition Clustering
└── 04_member4_kisanmitra_app.ipynb           # Member 4: Integration, Verification & Launch Notebook
```

---

## 3. Setup & Notebook Execution Order

```powershell
cd "c:\Users\likei\OneDrive\Desktop\ML Hackathon\KisanMitra"
python -m pip install -r requirements.txt
```

1. **Member 1 (Regression):** `01_member1_crop_yield_prediction.ipynb` → saves `m1_*` artifacts.
2. **Member 2 (Classification):** `02_member2_crop_classification.ipynb` → saves `m2_*` artifacts.
3. **Member 3 (Clustering):** `03_member3_farm_clustering.ipynb` → saves `m3_*` artifacts.
4. **Member 4 (Integration & Web App):** `04_member4_kisanmitra_app.ipynb` verifies zero-retrain loading, English-only demo outputs, 26-row batch evaluation, and can launch `launch_app.py`.

---

## 4. Team Ownership & Rubric Mapping

| Member | Artifact / Notebook | ML Paradigm | Key Safeguards & Highlights |
|--------|---------------------|-------------|-----------------------------|
| **Member 1** | `01_member1_crop_yield_prediction.ipynb` | Supervised Regression | Drops leaky `Production`, chronological split (`<=2016` / `>=2017`), `TimeSeriesSplit` CV, `TransformedTargetRegressor(log1p/expm1)`, Coconut `nuts/ha` vs non-Coconut `tonnes/ha` metrics |
| **Member 2** | `02_member2_crop_classification.ipynb` | Supervised Classification (Tabular) | 5-model benchmark with `StratifiedKFold(5)`, Macro-F1 / Log-Loss selection, 22x22 confusion matrix, top confusable pairs, confidence analysis & cleanliness caveat |
| **Member 3** | `03_member3_farm_clustering.ipynb` | Unsupervised Clustering | Strict label exclusion during fitting, K=2..10 sweep, DBSCAN comparison, dynamic centroid-based naming, post-hoc ARI/NMI + peer yield mapping |
| **Member 4** | `04_member4_kisanmitra_app.ipynb` + `app.py` + `web/` | Integration & Standalone Web App | Zero retraining, fault-tolerant `KisanMitraModelHub`, calibrated OOD tiers (`NORMAL`/`CAUTION`/`HIGH_OOD`), English-only FastAPI + offline HTML/CSS/JS UI, What-If explorer, batch CSV upload & HTML report export |

---

## 5. Dataset Provenance & Responsible AI Notice

- **Dataset A:** Agricultural Crop Yield in Indian States (1997–2020), Government of India (`data.gov.in`) / Kaggle (`crop_yield12.csv`).
- **Dataset B:** Crop Recommendation Soil & Climate Dataset (22 crops), Kaggle benchmark (`Crop_recommendation.xls`).
- See [DATASET_SELECTION.md](DATASET_SELECTION.md) for the complete 5-dataset audit.
- **Disclaimer:** KisanMitra is an educational decision-support prototype and does not replace certified laboratory soil testing or Krishi Vigyan Kendra (KVK) agronomic guidance. Coconut yield is reported in `nuts/ha`; all other crops are reported in `tonnes/ha`.
