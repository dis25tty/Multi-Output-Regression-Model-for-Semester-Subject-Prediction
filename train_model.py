from __future__ import annotations

import json
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
from sklearn.compose import ColumnTransformer
from sklearn.ensemble import RandomForestRegressor
from sklearn.impute import SimpleImputer
from sklearn.metrics import mean_absolute_error, r2_score
from sklearn.model_selection import train_test_split
from sklearn.multioutput import MultiOutputRegressor
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler

BASE_DIR = Path(__file__).resolve().parent
DATA_DIR = BASE_DIR / "data"
ARTIFACTS_DIR = BASE_DIR / "artifacts"

# Preferred real historical dataset path.
REAL_DATASET_PATH = DATA_DIR / "semester_subject_history.csv"
# Synthetic fallback data path.
SYNTHETIC_DATASET_PATH = DATA_DIR / "semester_subject_training_data.csv"
MODEL_PATH = ARTIFACTS_DIR / "semester_subject_model.joblib"
METRICS_PATH = ARTIFACTS_DIR / "semester_subject_metrics.json"

SUBJECTS = ["math", "science", "english", "social_science", "computer_science", "hindi"]
FEATURE_COLUMNS = [f"sem1_{subject}" for subject in SUBJECTS]
TARGET_COLUMNS = [f"sem2_{subject}" for subject in SUBJECTS]
REQUIRED_COLUMNS = FEATURE_COLUMNS + TARGET_COLUMNS


def generate_synthetic_dataset(rows: int = 1000, random_state: int = 42) -> pd.DataFrame:
    rng = np.random.default_rng(random_state)

    sem1_data = {f"sem1_{subject}": rng.integers(35, 96, size=rows) for subject in SUBJECTS}
    sem1_frame = pd.DataFrame(sem1_data)

    growth = rng.normal(3.5, 5.0, size=(rows, len(SUBJECTS)))
    peer_effect = (sem1_frame[FEATURE_COLUMNS].mean(axis=1).to_numpy().reshape(-1, 1) - 65) * 0.08
    sem2_raw = sem1_frame.to_numpy() + growth + peer_effect
    sem2_clipped = np.clip(np.round(sem2_raw, 1), 30, 100)

    sem2_frame = pd.DataFrame(sem2_clipped, columns=TARGET_COLUMNS)
    return pd.concat([sem1_frame, sem2_frame], axis=1)


def _normalize_columns(frame: pd.DataFrame) -> pd.DataFrame:
    # Allow relaxed CSV headers: case-insensitive and spaces/hyphens tolerant.
    normalized_map = {}
    for column in frame.columns:
        key = column.strip().lower().replace(" ", "_").replace("-", "_")
        normalized_map[column] = key
    return frame.rename(columns=normalized_map)


def _validate_real_dataset(frame: pd.DataFrame) -> tuple[pd.DataFrame, dict]:
    normalized = _normalize_columns(frame)

    missing = [column for column in REQUIRED_COLUMNS if column not in normalized.columns]
    if missing:
        raise ValueError(
            "Dataset missing required columns: " + ", ".join(missing)
        )

    selected = normalized[REQUIRED_COLUMNS].copy()
    for column in REQUIRED_COLUMNS:
        selected[column] = pd.to_numeric(selected[column], errors="coerce")

    before_rows = len(selected)
    selected = selected.dropna()
    dropped_rows = before_rows - len(selected)

    # Keep values in a reasonable exam range and remove impossible rows.
    for column in REQUIRED_COLUMNS:
        selected = selected[(selected[column] >= 0) & (selected[column] <= 100)]

    if len(selected) < 120:
        raise ValueError(
            f"Not enough usable rows after cleaning ({len(selected)}). At least 120 rows required."
        )

    info = {
        "raw_rows": int(before_rows),
        "usable_rows": int(len(selected)),
        "dropped_rows": int(dropped_rows),
    }
    return selected, info


def load_training_dataframe() -> tuple[pd.DataFrame, dict]:
    if REAL_DATASET_PATH.exists():
        raw = pd.read_csv(REAL_DATASET_PATH)
        cleaned, info = _validate_real_dataset(raw)
        return cleaned, {
            "data_source": "real_csv",
            "dataset_path": str(REAL_DATASET_PATH),
            **info,
            "fallback_reason": "",
        }

    synthetic = generate_synthetic_dataset()
    DATA_DIR.mkdir(exist_ok=True)
    synthetic.to_csv(SYNTHETIC_DATASET_PATH, index=False)
    return synthetic, {
        "data_source": "synthetic_fallback",
        "dataset_path": str(SYNTHETIC_DATASET_PATH),
        "raw_rows": int(len(synthetic)),
        "usable_rows": int(len(synthetic)),
        "dropped_rows": 0,
        "fallback_reason": f"Real dataset not found at {REAL_DATASET_PATH}",
    }


def build_pipeline() -> Pipeline:
    numeric_pipeline = Pipeline(
        steps=[
            ("imputer", SimpleImputer(strategy="median")),
            ("scaler", StandardScaler()),
        ]
    )
    preprocessor = ColumnTransformer(
        transformers=[
            ("numeric", numeric_pipeline, FEATURE_COLUMNS),
        ]
    )

    return Pipeline(
        steps=[
            ("preprocessor", preprocessor),
            (
                "model",
                MultiOutputRegressor(
                    RandomForestRegressor(
                        n_estimators=320,
                        max_depth=12,
                        min_samples_split=3,
                        min_samples_leaf=1,
                        random_state=42,
                        n_jobs=-1,
                    )
                ),
            ),
        ]
    )


def _per_subject_metrics(y_true: pd.DataFrame, y_pred: np.ndarray) -> tuple[dict, dict]:
    subject_mae = {}
    subject_r2 = {}
    for idx, target_name in enumerate(TARGET_COLUMNS):
        subject_mae[target_name] = round(
            float(mean_absolute_error(y_true.iloc[:, idx], y_pred[:, idx])), 2
        )
        subject_r2[target_name] = round(
            float(r2_score(y_true.iloc[:, idx], y_pred[:, idx])), 3
        )
    return subject_mae, subject_r2


def train_and_save() -> dict:
    DATA_DIR.mkdir(exist_ok=True)
    ARTIFACTS_DIR.mkdir(exist_ok=True)

    dataframe, source_info = load_training_dataframe()

    X = dataframe[FEATURE_COLUMNS]
    y = dataframe[TARGET_COLUMNS]

    X_train, X_test, y_train, y_test = train_test_split(
        X,
        y,
        test_size=0.2,
        random_state=42,
    )

    pipeline = build_pipeline()
    pipeline.fit(X_train, y_train)

    predictions = pipeline.predict(X_test)
    subject_mae, subject_r2 = _per_subject_metrics(y_test, predictions)

    metrics = {
        "data_source": source_info["data_source"],
        "dataset_path": source_info["dataset_path"],
        "fallback_reason": source_info["fallback_reason"],
        "raw_rows": source_info["raw_rows"],
        "usable_rows": source_info["usable_rows"],
        "dropped_rows": source_info["dropped_rows"],
        "mae_overall": round(float(mean_absolute_error(y_test, predictions)), 2),
        "r2_overall": round(float(r2_score(y_test, predictions, multioutput="uniform_average")), 3),
        "subject_mae": subject_mae,
        "subject_r2": subject_r2,
        "training_rows": int(len(X_train)),
        "test_rows": int(len(X_test)),
    }

    artifact = {
        "pipeline": pipeline,
        "feature_columns": FEATURE_COLUMNS,
        "target_columns": TARGET_COLUMNS,
        "subjects": SUBJECTS,
        "trained_on": {
            "data_source": source_info["data_source"],
            "dataset_path": source_info["dataset_path"],
            "usable_rows": source_info["usable_rows"],
        },
    }

    joblib.dump(artifact, MODEL_PATH)
    METRICS_PATH.write_text(json.dumps(metrics, indent=2), encoding="utf-8")
    return metrics


def ensure_model() -> dict:
    if MODEL_PATH.exists() and METRICS_PATH.exists():
        return json.loads(METRICS_PATH.read_text(encoding="utf-8"))
    return train_and_save()


if __name__ == "__main__":
    trained_metrics = train_and_save()
    print(json.dumps(trained_metrics, indent=2))
