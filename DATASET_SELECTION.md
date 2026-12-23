# Dataset Selection & Feasibility Audit — Project 11: KisanMitra

This document records the quantitative audit of all **5 agricultural datasets** discovered in the hackathon workspace, the justification for choosing the **Priority 2 (Paired Real-World Datasets)** strategy, leakage prevention decisions, domain caveats, and provenance metadata.

---

## 1. Summary Audit of All 5 Workspace Datasets

| # | File Name | Size | MD5 Prefix | Shape (Rows × Cols) | Missing % | Key Columns | Verdict |
|---|-----------|------|------------|---------------------|-----------|-------------|---------|
| 1 | `crop_yield12.csv` | 1.62 MB | `cefa48c7...` | `19,689 × 10` | `0.00%` | `Crop, Crop_Year, Season, State, Area, Production, Annual_Rainfall, Fertilizer, Pesticide, Yield` | **SELECTED (Dataset A — Member 1 & M3 Benchmark)** |
| 2 | `Crop_recommendation.xls`* | 150 KB | `5e743dd4...` | `2,200 × 8` | `0.00%` | `N, P, K, temperature, humidity, ph, rainfall, label` | **SELECTED (Dataset B — Member 2 & Member 3)** |
| 3 | `Crop_recommendation(1).xls`* | 150 KB | `5e743dd4...` | `2,200 × 8` | `0.00%` | Identical to #2 | **REJECTED (Exact MD5 Duplicate)** |
| 4 | `crop_yield.csv` | 1.49 MB | `358cfaf3...` | `19,689 × 9` | `0.00%` | Identical to #1 **without `Annual_Rainfall`** | **SUPERSEDED by `crop_yield12.csv`** |
| 5 | `india_rainfall_crop_yield_2014_2024.csv` | 934 KB | `ed8d00e7...` | `7,920 × 17` | `0.00%` | `State, District, Year, Season, Crop_Type, Rainfall_mm, Avg_Temperature_C, Humidity_percent, Soil_Type, Irrigation_Type, ..., Yield_ton_per_hectare, Market_Price_per_ton, Farmer_Profit_INR` | **REJECTED (Pure Uniform Synthetic Noise)** |

*\*Note: Both `.xls` files actually contain raw UTF-8 CSV bytes (`N,P,K,temperature,...`). Our loader `src/utils.py::load_tabular_file()` detects text CSV headers automatically even when the extension is `.xls`, and we saved the clean copy as `data/crop_recommendation.csv`.*

---

## 2. Why Priority 1 (Single Dataset) Was Rejected — Evidence Against `india_rainfall_crop_yield_2014_2024.csv`

Although `india_rainfall_crop_yield_2014_2024.csv` appears attractive on the surface (it has both yield and crop type plus weather and profit columns), our exploratory feasibility probe proved it is **independent uniform synthetic noise**:

- **Uniform marginal distributions**: `Rainfall_mm` ∈ `[400.8, 2199.6]`, `Avg_Temperature_C` ∈ `[18.0, 38.0]`, `Humidity_percent` ∈ `[35.0, 90.0]`, `Yield_ton_per_hectare` ∈ `[1.20, 8.50]` with virtually identical mean/std across every crop and season:
  - `Barley` mean yield = `4.83 ± 2.11`, `Rice` = `4.89 ± 2.11`, `Sugarcane` = `4.91 ± 2.09`, `Cotton` = `4.81 ± 2.14`, `Maize` = `4.72 ± 2.11`
  - `Kharif` mean yield = `4.80 ± 2.13`, `Rabi` = `4.85 ± 2.11`, `Zaid` = `4.85 ± 2.14`
- **Zero feature-target correlation** with `Yield_ton_per_hectare`:
  - `Rainfall_mm`: `+0.0061`
  - `Avg_Temperature_C`: `+0.0259`
  - `Humidity_percent`: `-0.0279`
  - `Fertilizer_Used_kg`: `-0.0021`
  - `Pesticide_Used_kg`: `-0.0063`
  - `Cultivated_Area_hectares`: `-0.0069`
  - `Year`: `-0.0209`
  - *(Only leaky `Farmer_Profit_INR` correlated at `+0.5450` because profit is computed from yield.)*
- **Baseline Random Forest signal check**:
  - **Regression (`Yield_ton_per_hectare`, no profit/price)**: Test **R² = `-0.0429`** (worse than predicting the mean!)
  - **Classification (`Crop_Type`, 8 classes)**: Test **Accuracy = `11.55%`** (worse than random guessing at `12.50%`!)

Building KisanMitra on this file would produce misleading, scientifically invalid predictions.

---

## 3. Selected Strategy — Priority 2: Paired Real-World Datasets

We selected two clean, widely benchmarked real-world Indian agricultural datasets and connected them via a transparent crop mapping bridge (`config.py::CROP_REC_TO_YIELD_MAP`):

1. **Dataset A — `data/india_crop_yield.csv` (from `crop_yield12.csv`)**
   - **Assigned to:** **Member 1** (Crop Yield Regression) + **Member 3** (post-hoc cluster peer yield benchmark)
   - **Coverage:** 30 Indian states, 55 crops, 6 seasons (`Autumn, Kharif, Rabi, Summer, Whole Year, Winter`), years `1997–2020`.
   - **Signal check (chronological split `<=2016` train, `>=2017` test, NO `Production`):**
     - `log1p(Yield)` Random Forest Test **R² ≈ `0.945`** (all crops) / **`0.912`** (excluding Coconut).
2. **Dataset B — `data/crop_recommendation.csv` (from `Crop_recommendation.xls`)**
   - **Assigned to:** **Member 2** (Tabular Crop Suitability Classification) + **Member 3** (Unsupervised Farm Growing-Condition Clustering)
   - **Coverage:** 22 balanced crops (100 rows each originally; 97–100 rows per class after holdout split), 7 numeric soil & weather features (`N, P, K, temperature, humidity, ph, rainfall`).
   - **Signal check:** RF Classification Macro-F1 ≈ `0.995`; KMeans (`K=7`) Silhouette ≈ `0.333`, Davies-Bouldin ≈ `1.107`.

### Crop Bridge Mapping (Connecting Member 2/3 to Member 1 Benchmarks)
13 crops map cleanly between Dataset B labels and Dataset A crop names:
`rice → Rice`, `maize → Maize`, `chickpea → Gram`, `pigeonpeas → Arhar/Tur`, `mothbeans → Moth`, `mungbean → Moong(Green Gram)`, `blackgram → Urad`, `lentil → Masoor`, `banana → Banana`, `coconut → Coconut`, `cotton → Cotton(lint)`, `jute → Jute`, `kidneybeans → Peas & beans (Pulses)`.

---

## 4. Data Leakage Decisions & Domain Caveats

1. **Mandatory Leakage Drop (`Production`)**: In `crop_yield12.csv`, `Yield ≈ Production / Area` (`47.6%` of rows match within `0.05`, median diff `0.056`). Including `Production` alongside `Area` would let a regressor reconstruct the target algebraically. **`Production` is strictly dropped before any preprocessing or modeling in Member 1.**
2. **Cross-Task Target Isolation**:
   - Member 1 never sees Dataset B's `label`.
   - Member 2 never sees `Yield` or `Production`.
   - Member 3 **never sees `label`** during imputation, scaling, K-selection, or fitting; `label` is inspected strictly **post-hoc** for external ARI/NMI validation and human-readable cluster profiling.
3. **Chronological Split Policy (Member 1)**: Because `Crop_Year` spans `1997–2020`, Member 1 uses a **time-aware split**: `Crop_Year <= 2016` (training, with `TimeSeriesSplit(n_splits=4)` CV) and `Crop_Year >= 2017` (future test set). Random splitting would leak year-level national rates into validation.
4. **Annual National Input Rates Audit (`Fertilizer/Area`, `Pesticide/Area`)**: Audit showed exactly **1 unique `Fertilizer/Area` ratio per `Crop_Year`** (all 24 years). Therefore, in this historical dataset, `Fertilizer` and `Pesticide` scale proportionally with `Area × national_year_rate` (e.g., Fertilizer rate rises from ~`95 kg/ha` in 1997 to ~`194 kg/ha` in 2020). This is explicitly documented in Member 1's notebook and flags caution when a user enters farm-specific fertilizer values far from historical ratios.
5. **Unit Heterogeneity (`Coconut`)**: In `india_crop_yield.csv`, `Coconut` yields are reported in **nuts/hectare** (median `~8,466`, max `21,105`), whereas all other 54 crops are reported in **tonnes/hectare** (median `~1.03`). Member 1 therefore reports **both** overall metrics (`log1p(Yield)` R² / RMSLE and raw metrics) **and** non-Coconut tonnes/ha metrics (`MAE`, `RMSE`, `R²`), Member 3 excludes Coconut from cluster tonnes/ha averages, and Member 4 displays explicit unit labels (`nuts/ha` vs `tonnes/ha`).
6. **Clean Dataset Caveat (Member 2)**: The Crop Recommendation dataset is compact and cleanly separated (near-99% accuracy with tree models). We transparently note in Member 2's notebook that real field soils exhibit more noise, missing sensors, and overlapping suitability bands.
7. **Held-Out Unseen Test Set (`data/unseen_test_inputs.csv`)**: Split **before** any preprocessing/training via `prepare_data.py`:
   - `24` real paired unseen rows removed from `india_crop_yield.csv` (`19,689 → 19,665` rows, sampled from `Crop_Year >= 2017` across diverse states & crops) and `crop_recommendation.csv` (`2,200 → 2,176` rows).
   - `2` intentional Out-of-Distribution / edge-case rows (`FARM_OOD_01`: extreme drought/hyper-alkaline/over-fertilized; `FARM_OOD_02`: unseen `State='Ladakh'`, `Crop='Saffron'`, `Season='Monsoon'`, `humidity=104%`, freezing acidic flood).
   - **All target columns (`Yield`, `Production`, `label`) are stripped.** Exact row overlap with both training CSVs is programmatically asserted to be `0`.

---

## 5. Provenance & Licensing Notes

- **Dataset A (`india_crop_yield.csv`)**: Derived from `crop_yield12.csv` (Government of India agricultural statistics via Directorate of Economics & Statistics / `data.gov.in`, commonly republished on Kaggle under open public/educational use).
- **Dataset B (`crop_recommendation.csv`)**: Derived from `Crop_recommendation.xls` (Kaggle Crop Recommendation Benchmark compiled from Indian Chamber of Food and Agriculture / rainfall & soil public records; open educational use).
- **Usage Scope**: Hackathon & educational decision-support prototype only. No personally identifiable farmer data is used.
