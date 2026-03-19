# Semester Subject Prediction

A Flask + ML demo that stores one full Sem 1 subject sheet per student and predicts Sem 2 marks for each subject.

## Stack

- `Flask` for the web app and JSON APIs
- `SQLite` for student and semester record storage
- `scikit-learn` `MultiOutputRegressor(RandomForestRegressor)` for per-subject prediction
- `pandas` and `numpy` for synthetic training data generation
- Plain `HTML`, `CSS`, and `JavaScript` for the UI

## Run locally

```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
python3 train_model.py
python3 app.py
```

Open `http://127.0.0.1:5000`.

## Flow

1. Fetch by `roll number`.
2. If student exists, view history and add/edit a semester entry.
3. If student does not exist, enter name and save first semester sheet.
4. Enter Sem 1 marks once for all subjects.
5. App predicts Sem 2 marks per subject and stores the entry.

## Model behavior

- Input features: `sem1_math`, `sem1_science`, `sem1_english`, `sem1_social_science`, `sem1_computer_science`, `sem1_hindi`
- Targets: matching `sem2_*` subject marks
- Output: six predicted Sem 2 marks and overall summary stats
- Training source:
  - Preferred: real CSV at `data/semester_subject_history.csv`
  - Fallback: synthetic data generator (used only if real CSV is missing/invalid)

## Expected Real CSV Schema

Place your real historical dataset at `data/semester_subject_history.csv` with these required columns:

- `sem1_math`
- `sem1_science`
- `sem1_english`
- `sem1_social_science`
- `sem1_computer_science`
- `sem1_hindi`
- `sem2_math`
- `sem2_science`
- `sem2_english`
- `sem2_social_science`
- `sem2_computer_science`
- `sem2_hindi`

Notes:
- Column matching is case-insensitive and tolerant to spaces/hyphens (e.g., `Sem1 Math` works).
- Values must be numeric in `0-100`.
- Rows with missing/non-numeric values are dropped during cleaning.
- At least `120` usable rows are required; otherwise training falls back to synthetic data.

## Project layout

- `app.py`: Flask routes, prediction orchestration, analytics payloads
- `database.py`: SQLite schema, migrations, and CRUD helpers
- `train_model.py`: synthetic data generation and training pipeline
- `templates/overview.html`: overview dashboard (`/`)
- `templates/students.html`: student directory + add form (`/students`)
- `templates/student_detail.html`: student profile page (`/students/<roll_no>`)
- `static/overview.js`: overview charts and KPIs
- `static/students.js`: search/list/add-student UX
- `static/student_detail.js`: profile rendering, record editing, and charts
- `static/styles.css`: shared styling system

### Legacy files

- `templates/index.html` and `static/app.js` are retained as legacy and are not used by current routes.

## Artifacts and data

- Model artifact: `artifacts/semester_subject_model.joblib`
- Metrics: `artifacts/semester_subject_metrics.json`
- Training CSV: `data/semester_subject_training_data.csv`
- Preferred real CSV source: `data/semester_subject_history.csv`
- App database: `data/student_tracker.db`
