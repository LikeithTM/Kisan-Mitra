"""Central configuration for Project 11 — KisanMitra (English-Only)."""

from __future__ import annotations

import os
from pathlib import Path

# Avoid Windows `wmic` LookupError warnings from joblib/loky on Python 3.11+
os.environ.setdefault("LOKY_MAX_CPU_COUNT", str(os.cpu_count() or 4))

# Core directories
ROOT_DIR = Path(__file__).resolve().parent
WORKSPACE_RAW_DIR = ROOT_DIR.parent
DATA_DIR = ROOT_DIR / "data"
SRC_DIR = ROOT_DIR / "src"
WEB_DIR = ROOT_DIR / "web"
ARTIFACTS_DIR = ROOT_DIR / "artifacts"
REPORTS_DIR = ROOT_DIR / "reports"

for _d in (DATA_DIR, ARTIFACTS_DIR, REPORTS_DIR, WEB_DIR):
    _d.mkdir(parents=True, exist_ok=True)

# Raw source files (located one level above KisanMitra/)
RAW_YIELD_FILE = WORKSPACE_RAW_DIR / "crop_yield12.csv"
RAW_CROP_REC_FILE = WORKSPACE_RAW_DIR / "Crop_recommendation.xls"

# Clean organized datasets
INDIA_YIELD_CSV = DATA_DIR / "india_crop_yield.csv"
CROP_REC_CSV = DATA_DIR / "crop_recommendation.csv"
UNSEEN_TEST_CSV = DATA_DIR / "unseen_test_inputs.csv"

# Model artifact paths (Member 1 -> 3 produce, Member 4 consumes without retraining)
M1_PIPELINE_PATH = ARTIFACTS_DIR / "m1_yield_pipeline.joblib"
M1_SCHEMA_PATH = ARTIFACTS_DIR / "m1_schema.json"
M1_METRICS_PATH = ARTIFACTS_DIR / "m1_metrics.json"

M2_PIPELINE_PATH = ARTIFACTS_DIR / "m2_classifier_pipeline.joblib"
M2_SCHEMA_PATH = ARTIFACTS_DIR / "m2_schema.json"
M2_METRICS_PATH = ARTIFACTS_DIR / "m2_metrics.json"

M3_PIPELINE_PATH = ARTIFACTS_DIR / "m3_cluster_pipeline.joblib"
M3_SCHEMA_PATH = ARTIFACTS_DIR / "m3_schema.json"
M3_PROFILES_PATH = ARTIFACTS_DIR / "m3_cluster_profiles.json"
M3_METRICS_PATH = ARTIFACTS_DIR / "m3_metrics.json"

# Reproducibility
RANDOM_STATE = 42

# Member 1: Crop Yield Regression (India State-Level Dataset)
M1_TARGET = "Yield"
M1_DROP_LEAKAGE = ["Production"]  # Yield ~= Production / Area -> MUST DROP
M1_CAT_FEATURES = ["Crop", "Season", "State"]
M1_NUM_FEATURES = ["Crop_Year", "Area", "Annual_Rainfall", "Fertilizer", "Pesticide"]
M1_FEATURES = M1_CAT_FEATURES + M1_NUM_FEATURES
M1_TRAIN_MAX_YEAR = 2016  # Chronological split: <=2016 train, >=2017 test
COCONUT_CROP_NAME = "Coconut"

# Member 2: Tabular Crop Classification (Crop Recommendation Dataset)
M2_TARGET = "label"
M2_FEATURES = ["N", "P", "K", "temperature", "humidity", "ph", "rainfall"]

# Member 3: Farm Growing-Condition Clustering (Unsupervised — NEVER uses `label`)
M3_FEATURES = ["N", "P", "K", "temperature", "humidity", "ph", "rainfall"]

# Bridge mapping from Crop Recommendation labels (M2/M3) -> India Crop Yield names (M1)
CROP_REC_TO_YIELD_MAP = {
    "rice": "Rice",
    "maize": "Maize",
    "chickpea": "Gram",
    "pigeonpeas": "Arhar/Tur",
    "mothbeans": "Moth",
    "mungbean": "Moong(Green Gram)",
    "blackgram": "Urad",
    "lentil": "Masoor",
    "banana": "Banana",
    "coconut": "Coconut",
    "cotton": "Cotton(lint)",
    "jute": "Jute",
    "kidneybeans": "Peas & beans (Pulses)",
}

# Dataset provenance & attribution
DATASET_ATTRIBUTION = {
    "dataset_a": {
        "name": "Agricultural Crop Yield in Indian States (1997-2020)",
        "local_source": "crop_yield12.csv -> data/india_crop_yield.csv",
        "origin": "Government of India (Directorate of Economics & Statistics / data.gov.in) compiled on Kaggle",
        "note": "Coconut yield is reported in nuts/hectare; all other 54 crops are in tonnes/hectare. Fertilizer/Area and Pesticide/Area reflect annual national rates per Crop_Year.",
        "used_by": ["Member 1 (Yield Regression)", "Member 3 (Post-hoc Peer Yield Benchmark)"],
    },
    "dataset_b": {
        "name": "Crop Recommendation Soil & Climate Dataset",
        "local_source": "Crop_recommendation.xls (UTF-8 CSV bytes) -> data/crop_recommendation.csv",
        "origin": "Indian Chamber of Food and Agriculture / Kaggle Crop Recommendation Benchmark",
        "note": "22 balanced crops (N, P, K, temperature, humidity, ph, rainfall). Compact benchmark dataset; real-world soils show more overlap and variance.",
        "used_by": ["Member 2 (Crop Classification)", "Member 3 (Farm Clustering)"],
    },
}

# Concise audit table for Transparency & Ethics tab
DATASET_AUDIT_SUMMARY = [
    {
        "file": "crop_yield12.csv",
        "shape": "19,689 x 10",
        "status": "Selected (Dataset A)",
        "reason": "Real historical Indian state-level yields (1997-2020) including Annual_Rainfall; used for M1 regression and M3 peer yield benchmarks.",
    },
    {
        "file": "Crop_recommendation.xls",
        "shape": "2,200 x 8",
        "status": "Selected (Dataset B)",
        "reason": "Clean balanced 22-crop soil & weather dataset (CSV bytes inside .xls extension); used for M2 classification and M3 clustering.",
    },
    {
        "file": "Crop_recommendation(1).xls",
        "shape": "2,200 x 8",
        "status": "Rejected (Duplicate)",
        "reason": "Exact MD5 duplicate (5e743dd4...) of Crop_recommendation.xls.",
    },
    {
        "file": "crop_yield.csv",
        "shape": "19,689 x 9",
        "status": "Superseded",
        "reason": "Identical rows to crop_yield12.csv but missing the Annual_Rainfall feature.",
    },
    {
        "file": "india_rainfall_crop_yield_2014_2024.csv",
        "shape": "7,920 x 17",
        "status": "Rejected (Synthetic Noise)",
        "reason": "Independent uniform random distributions (RF Yield R2 = -0.043; RF Crop Accuracy = 11.55% vs 12.5% chance; zero signal without leaky profit).",
    },
]

# Responsible AI Disclaimer (English & Kannada)
DISCLAIMER_EN = (
    "DISCLAIMER: KisanMitra is an educational ML decision-support prototype and does NOT replace "
    "professional agronomic advice, certified laboratory soil testing, or local weather alerts. "
    "Always verify fertilizer dosages, pesticide applications, and crop selection with your nearest "
    "Krishi Vigyan Kendra (KVK), State Agriculture Department officer, or certified agronomist "
    "before making field-level or financial decisions. Historical state-level yield forecasts are "
    "statistical averages and may differ from micro-plot outcomes. Note: Coconut yields are reported "
    "in nuts/ha, while all other crops are reported in tonnes/ha."
)
DISCLAIMER_KN = (
    "ಹಕ್ಕುತ್ಯಾಗ: ಕಿಸಾನ್‌ಮಿತ್ರವು ಒಂದು ಶೈಕ್ಷಣಿಕ ML ನಿರ್ಧಾರ-ಬೆಂಬಲ ಮಾದರಿಯಾಗಿದ್ದು, ವೃತ್ತಿಪರ ಕೃಷಿ ಸಲಹೆ, "
    "ಪ್ರಮಾಣೀಕೃತ ಪ್ರಯೋಗಾಲಯ ಮಣ್ಣು ಪರೀಕ್ಷೆ ಅಥವಾ ಸ್ಥಳೀಯ ಹವಾಮಾನ ಎಚ್ಚರಿಕೆಗಳಿಗೆ ಪರ್ಯಾಯವಲ್ಲ. "
    "ಗೊಬ್ಬರದ ಪ್ರಮಾಣ, ಕೀಟನಾಶಕ ಬಳಕೆ ಮತ್ತು ಬೆಳೆ ಆಯ್ಕೆಯ ಬಗ್ಗೆ ಕ್ಷೇತ್ರ ಮಟ್ಟದ ಅಥವಾ ಆರ್ಥಿಕ ನಿರ್ಧಾರಗಳನ್ನು "
    "ತೆಗೆದುಕೊಳ್ಳುವ ಮೊದಲು ನಿಮ್ಮ ಹತ್ತಿರದ ಕೃಷಿ ವಿಜ್ಞಾನ ಕೇಂದ್ರ (KVK), ರಾಜ್ಯ ಕೃಷಿ ಇಲಾಖೆಯ ಅಧಿಕಾರಿ ಅಥವಾ "
    "ಪ್ರಮಾಣೀಕೃತ ಕೃಷಿ ತಜ್ಞರಿಂದ ದೃಢೀಕರಿಸಿ. ಐತಿಹಾಸಿಕ ರಾಜ್ಯ-ಮಟ್ಟದ ಇಳುವರಿ ಅಂದಾಜುಗಳು ಅಂಕಿಅಂಶಗಳ ಸರಾಸರಿಗಳಾಗಿದ್ದು "
    "ಸಣ್ಣ ಜಮೀನುಗಳ ಫಲಿತಾಂಶಕ್ಕಿಂತ ಭಿನ್ನವಾಗಿರಬಹುದು. ಗಮನಿಸಿ: ತೆಂಗಿನಕಾಯಿ ಇಳುವರಿಯನ್ನು ಕಾಯಿಗಳು/ಹೆಕ್ಟೇರ್ "
    "(nuts/ha) ನಲ್ಲಿ ಮತ್ತು ಉಳಿದ ಎಲ್ಲಾ ಬೆಳೆಗಳನ್ನು ಟನ್/ಹೆಕ್ಟೇರ್ (tonnes/ha) ನಲ್ಲಿ ತೋರಿಸಲಾಗಿದೆ."
)
DISCLAIMER = DISCLAIMER_EN
