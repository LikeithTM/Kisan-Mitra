"""One-shot data preparation script for KisanMitra.

1. Loads raw `crop_yield12.csv` and `Crop_recommendation.xls` safely (stripping whitespace).
2. Splits off 24 held-out rows from each dataset BEFORE any modeling/preprocessing.
3. Saves clean modeling datasets:
   - `data/india_crop_yield.csv`     (19,665 rows)
   - `data/crop_recommendation.csv`  (2,176 rows)
4. Builds `data/unseen_test_inputs.csv` (26 rows = 24 unseen real paired rows + 2 OOD rows)
   with ALL target columns (`Yield`, `Production`, `label`) stripped.
5. Verifies programmatically: zero target columns & zero overlap with training sets.
"""

from __future__ import annotations

import numpy as np
import pandas as pd

import config
from src.utils import load_tabular_file


def main() -> None:
    rng = np.random.default_rng(config.RANDOM_STATE)

    # 1. Load raw source files
    df_cy = load_tabular_file(config.RAW_YIELD_FILE, strip_strings=True)
    df_cr = load_tabular_file(config.RAW_CROP_REC_FILE, strip_strings=True)

    print(f"Loaded raw crop_yield12.csv: {df_cy.shape}")
    print(f"Loaded raw Crop_recommendation.xls: {df_cr.shape}")

    # Assign stable original row IDs for exact overlap checking
    df_cy = df_cy.reset_index(drop=True)
    df_cr = df_cr.reset_index(drop=True)

    # 2. Deterministically select 24 diverse held-out rows from crop_yield12 (Crop_Year >= 2017)
    recent = df_cy[df_cy["Crop_Year"] >= 2017].copy()

    priority_states = ["Karnataka", "Punjab", "Maharashtra", "Assam", "Tamil Nadu", "Uttar Pradesh"]
    priority_crops = ["Rice", "Maize", "Wheat", "Cotton(lint)", "Gram", "Banana", "Coconut", "Sugarcane"]

    selected_cy_idx: list[int] = []
    # First pick one row per priority crop, cycling through priority states
    for i, crop in enumerate(priority_crops):
        st = priority_states[i % len(priority_states)]
        cand = recent[(recent["Crop"] == crop) & (recent["State"] == st)]
        if cand.empty:
            cand = recent[recent["Crop"] == crop]
        if not cand.empty:
            pick = int(cand.sample(n=1, random_state=config.RANDOM_STATE + i).index[0])
            if pick not in selected_cy_idx:
                selected_cy_idx.append(pick)

    # Next add diverse state + overlapping crop pairs (M2/M3 mappable crops)
    extra_crops = ["Arhar/Tur", "Moong(Green Gram)", "Urad", "Masoor", "Jute", "Moth", "Peas & beans (Pulses)"]
    for j, crop in enumerate(extra_crops):
        if len(selected_cy_idx) >= 24:
            break
        st = priority_states[(j + 2) % len(priority_states)]
        cand = recent[(recent["Crop"] == crop) & (recent["State"] == st) & (~recent.index.isin(selected_cy_idx))]
        if cand.empty:
            cand = recent[(recent["Crop"] == crop) & (~recent.index.isin(selected_cy_idx))]
        if not cand.empty:
            pick = int(cand.sample(n=1, random_state=config.RANDOM_STATE + 100 + j).index[0])
            selected_cy_idx.append(pick)

    # Fill remainder to 24 from diverse states in priority_states then anywhere in recent
    remaining_needed = 24 - len(selected_cy_idx)
    if remaining_needed > 0:
        pool = recent[(~recent.index.isin(selected_cy_idx)) & (recent["State"].isin(priority_states))]
        if len(pool) < remaining_needed:
            pool = recent[~recent.index.isin(selected_cy_idx)]
        extra_picks = pool.sample(n=remaining_needed, random_state=config.RANDOM_STATE + 200).index.tolist()
        selected_cy_idx.extend([int(x) for x in extra_picks])

    assert len(selected_cy_idx) == 24, f"Expected 24 CY holdout rows, got {len(selected_cy_idx)}"
    cy_holdout = df_cy.loc[selected_cy_idx].reset_index(drop=True)
    cy_model = df_cy.drop(index=selected_cy_idx).reset_index(drop=True)

    # 3. Deterministically select 24 held-out rows from Crop_recommendation, pairing crops where possible
    yield_to_cr = {v: k for k, v in config.CROP_REC_TO_YIELD_MAP.items()}
    selected_cr_idx: list[int] = []
    cr_rows_ordered: list[pd.Series] = []
    all_cr_crops = sorted(df_cr["label"].unique().tolist())

    for k in range(24):
        cy_crop = cy_holdout.loc[k, "Crop"]
        preferred_cr = yield_to_cr.get(cy_crop)
        if preferred_cr:
            cand = df_cr[(df_cr["label"] == preferred_cr) & (~df_cr.index.isin(selected_cr_idx))]
        else:
            cand = pd.DataFrame()
        if cand.empty:
            # Pick a diverse crop not yet heavily used
            pick_crop = all_cr_crops[k % len(all_cr_crops)]
            cand = df_cr[(df_cr["label"] == pick_crop) & (~df_cr.index.isin(selected_cr_idx))]
        if cand.empty:
            cand = df_cr[~df_cr.index.isin(selected_cr_idx)]
        pick = int(cand.sample(n=1, random_state=config.RANDOM_STATE + 300 + k).index[0])
        selected_cr_idx.append(pick)
        cr_rows_ordered.append(df_cr.loc[pick])

    assert len(selected_cr_idx) == 24
    cr_holdout = pd.DataFrame(cr_rows_ordered).reset_index(drop=True)
    cr_model = df_cr.drop(index=selected_cr_idx).reset_index(drop=True)

    # 4. Save clean modeling datasets
    cy_model.to_csv(config.INDIA_YIELD_CSV, index=False, encoding="utf-8")
    cr_model.to_csv(config.CROP_REC_CSV, index=False, encoding="utf-8")

    # 5. Assemble unseen_test_inputs.csv (NO targets: drop Yield, Production, label)
    unseen_rows: list[dict] = []
    for k in range(24):
        cy_r = cy_holdout.loc[k]
        cr_r = cr_holdout.loc[k]
        matched = yield_to_cr.get(cy_r["Crop"]) == cr_r["label"]
        unseen_rows.append({
            "Farm_ID": f"FARM_{k+1:02d}",
            "State": cy_r["State"],
            "Crop": cy_r["Crop"],
            "Season": cy_r["Season"],
            "Crop_Year": int(cy_r["Crop_Year"]),
            "Area": float(cy_r["Area"]),
            "Annual_Rainfall": float(cy_r["Annual_Rainfall"]),
            "Fertilizer": float(cy_r["Fertilizer"]),
            "Pesticide": float(cy_r["Pesticide"]),
            "N": float(cr_r["N"]),
            "P": float(cr_r["P"]),
            "K": float(cr_r["K"]),
            "temperature": round(float(cr_r["temperature"]), 2),
            "humidity": round(float(cr_r["humidity"]), 2),
            "ph": round(float(cr_r["ph"]), 2),
            "rainfall": round(float(cr_r["rainfall"]), 2),
            "Scenario_Note": (
                f"Held-out unseen farm (paired crop={cr_r['label']})"
                if matched else
                f"Held-out unseen farm (M1 crop={cy_r['Crop']}, soil profile paired from benchmark)"
            ),
        })

    # Add 2 intentional OOD / edge-case rows
    unseen_rows.append({
        "Farm_ID": "FARM_OOD_01",
        "State": "Karnataka",
        "Crop": "Rice",
        "Season": "Kharif",
        "Crop_Year": 2024,
        "Area": 2.5,
        "Annual_Rainfall": 15.0,
        "Fertilizer": 5000.0,
        "Pesticide": 250.0,
        "N": 260.0,
        "P": 210.0,
        "K": 280.0,
        "temperature": 51.5,
        "humidity": 4.5,
        "ph": 11.4,
        "rainfall": 3.0,
        "Scenario_Note": "Intentional OOD: Extreme drought, hyper-alkaline pH, over-fertilized",
    })
    unseen_rows.append({
        "Farm_ID": "FARM_OOD_02",
        "State": "Ladakh",
        "Crop": "Saffron",
        "Season": "Monsoon",
        "Crop_Year": 2025,
        "Area": 1.0,
        "Annual_Rainfall": 9500.0,
        "Fertilizer": 180.0,
        "Pesticide": 0.4,
        "N": 5.0,
        "P": 2.0,
        "K": 3.0,
        "temperature": -3.5,
        "humidity": 104.0,
        "ph": 2.2,
        "rainfall": 850.0,
        "Scenario_Note": "Intentional OOD: Unseen State/Crop/Season, freezing acidic flood, humidity>100%",
    })

    df_unseen = pd.DataFrame(unseen_rows)
    df_unseen.to_csv(config.UNSEEN_TEST_CSV, index=False, encoding="utf-8")

    # 6. Programmatic leakage & overlap verification
    forbidden_cols = {"Yield", "Production", "label", "yield", "production"}
    present_forbidden = forbidden_cols.intersection(df_unseen.columns)
    assert not present_forbidden, f"Target/leakage columns found in unseen CSV: {present_forbidden}"

    # Verify zero exact feature-row overlap between the 24 real unseen rows and modeling datasets
    cy_key_cols = ["Crop", "Crop_Year", "Season", "State", "Area", "Annual_Rainfall", "Fertilizer", "Pesticide"]
    cy_unseen_real = df_unseen.iloc[:24][cy_key_cols]
    cy_merged = cy_unseen_real.merge(cy_model[cy_key_cols].drop_duplicates(), on=cy_key_cols, how="inner")
    assert len(cy_merged) == 0, f"Found {len(cy_merged)} overlapping M1 rows!"

    cr_key_cols = ["N", "P", "K", "temperature", "humidity", "ph", "rainfall"]
    cr_model_cmp = cr_model[cr_key_cols].copy()
    for c in ["temperature", "humidity", "ph", "rainfall"]:
        cr_model_cmp[c] = cr_model_cmp[c].round(2)
    cr_unseen_real = df_unseen.iloc[:24][cr_key_cols].copy()
    cr_merged = cr_unseen_real.merge(cr_model_cmp.drop_duplicates(), on=cr_key_cols, how="inner")
    assert len(cr_merged) == 0, f"Found {len(cr_merged)} overlapping M2/M3 rows!"

    # Sanity check class counts in cr_model (should be balanced ~98-100 each)
    print("\n=== VERIFICATION PASSED ===")
    print(f"data/india_crop_yield.csv    : {cy_model.shape} (train <=2016: {(cy_model['Crop_Year']<=2016).sum()}, test >=2017: {(cy_model['Crop_Year']>=2017).sum()})")
    print(f"data/crop_recommendation.csv : {cr_model.shape} (classes: {cr_model['label'].nunique()}, min/max per class: {cr_model['label'].value_counts().min()}/{cr_model['label'].value_counts().max()})")
    print(f"data/unseen_test_inputs.csv  : {df_unseen.shape} (columns: {list(df_unseen.columns)})")
    print("Target/leakage columns in unseen CSV: NONE")
    print("Exact row overlap with M1 training CSV: 0")
    print("Exact row overlap with M2/M3 training CSV: 0")


if __name__ == "__main__":
    main()
