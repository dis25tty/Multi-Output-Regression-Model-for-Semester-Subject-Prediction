from __future__ import annotations

import json
from collections import defaultdict

import joblib
import pandas as pd
from flask import Flask, jsonify, render_template, request

from database import (
    create_semester_record,
    create_student,
    get_all_semester_records,
    get_semester_record,
    get_semester_records,
    get_student_by_roll,
    init_db,
    list_students,
    update_semester_record,
    update_student_name,
)
from train_model import METRICS_PATH, MODEL_PATH, ensure_model

SUBJECT_LABELS = {
    "math": "Mathematics",
    "science": "Science",
    "english": "English",
    "social_science": "Social Science",
    "computer_science": "Computer Science",
    "hindi": "Hindi",
}
SEM1_COLUMNS = [f"sem1_{subject}" for subject in SUBJECT_LABELS]
PRED_COLUMNS = [f"pred_sem2_{subject}" for subject in SUBJECT_LABELS]
ACTUAL_COLUMNS = [f"actual_sem2_{subject}" for subject in SUBJECT_LABELS]

app = Flask(__name__)
init_db()


def load_artifact() -> dict:
    ensure_model()
    return joblib.load(MODEL_PATH)


ARTIFACT = load_artifact()
PIPELINE = ARTIFACT["pipeline"]
FEATURE_COLUMNS = ARTIFACT["feature_columns"]
TARGET_COLUMNS = ARTIFACT["target_columns"]
SUBJECTS = ARTIFACT["subjects"]


def parse_semester_payload(data: dict) -> dict:
    payload = {
        "sem1_math": float(data["sem1_math"]),
        "sem1_science": float(data["sem1_science"]),
        "sem1_english": float(data["sem1_english"]),
        "sem1_social_science": float(data["sem1_social_science"]),
        "sem1_computer_science": float(data["sem1_computer_science"]),
        "sem1_hindi": float(data["sem1_hindi"]),
    }

    for key, value in payload.items():
        if value < 0 or value > 100:
            raise ValueError(f"{key} must be between 0 and 100.")
    return payload


def parse_topics_map(data: dict, field_name: str) -> dict:
    raw = data.get(field_name, {})
    if isinstance(raw, str):
        cleaned = raw.strip()
        raw = {} if not cleaned else json.loads(cleaned)

    if not isinstance(raw, dict):
        raise ValueError(f"{field_name} must be an object with subject keys.")

    normalized = {}
    for subject in SUBJECTS:
        values = raw.get(subject, [])
        if isinstance(values, str):
            values = [values]
        if not isinstance(values, list):
            raise ValueError(f"{field_name}.{subject} must be a list of topics.")

        deduped = []
        for item in values:
            topic = str(item).strip()
            if topic and topic not in deduped:
                deduped.append(topic[:80])
        normalized[subject] = deduped
    return normalized


def parse_insight_payload(data: dict) -> dict:
    strong_topics = parse_topics_map(data, "strong_topics_by_subject")
    weak_topics = parse_topics_map(data, "weak_topics_by_subject")
    improvement_notes = str(data.get("improvement_notes", "")).strip()[:500]
    return {
        "strong_topics_by_subject": json.dumps(strong_topics),
        "weak_topics_by_subject": json.dumps(weak_topics),
        "improvement_notes": improvement_notes,
    }


def decode_topics(raw: str | None) -> dict:
    if not raw:
        return {subject: [] for subject in SUBJECTS}

    try:
        parsed = json.loads(raw)
    except json.JSONDecodeError:
        parsed = {}

    output = {}
    for subject in SUBJECTS:
        value = parsed.get(subject, []) if isinstance(parsed, dict) else []
        output[subject] = value if isinstance(value, list) else []
    return output


def predict_sem2(payload: dict) -> dict:
    feature_row = pd.DataFrame([{column: payload[column] for column in FEATURE_COLUMNS}])
    predictions = PIPELINE.predict(feature_row)[0]
    predicted_map = {}
    for index, target in enumerate(TARGET_COLUMNS):
        predicted_map[target.replace("sem2_", "pred_sem2_")] = round(float(predictions[index]), 1)
    return predicted_map


def resolve_student(data: dict, allow_create: bool = True):
    roll_no = str(data.get("roll_no", "")).strip()
    name = str(data.get("name", "")).strip()
    if not roll_no:
        raise ValueError("Roll number is required.")

    student = get_student_by_roll(roll_no)
    if student is None:
        if not allow_create:
            raise ValueError("Student not found for this roll number.")
        if not name:
            raise ValueError("Name is required for new student.")
        return create_student(roll_no, name)

    if name and name != student["name"]:
        return update_student_name(int(student["id"]), name)
    return student


def serialize_student_list_item(row: dict) -> dict:
    return {
        "roll_no": row["roll_no"] or "",
        "name": row["name"],
        "entries_logged": int(row["entries_logged"] or 0),
        "last_recorded_at": row["last_recorded_at"],
    }


def subject_block(record: dict, sem_prefix: str) -> dict:
    block = {}
    for subject, label in SUBJECT_LABELS.items():
        key = f"{sem_prefix}_{subject}"
        block[subject] = {
            "label": label,
            "score": round(float(record[key]), 1),
        }
    return block


def serialize_history(records: list[dict]) -> list[dict]:
    history = []
    for record in reversed(records):
        actual_block = {}
        for subject, label in SUBJECT_LABELS.items():
            actual_key = f"actual_sem2_{subject}"
            value = record[actual_key]
            actual_block[subject] = {
                "label": label,
                "score": round(float(value), 1) if value is not None else None,
            }
        history.append(
            {
                "id": int(record["id"]),
                "recorded_at": record["recorded_at"],
                "sem1": subject_block(record, "sem1"),
                "pred_sem2": subject_block(record, "pred_sem2"),
                "actual_sem2": actual_block,
                "sem1_total": round(sum(float(record[column]) for column in SEM1_COLUMNS), 1),
                "pred_sem2_total": round(sum(float(record[column]) for column in PRED_COLUMNS), 1),
                "strong_topics_by_subject": decode_topics(record["strong_topics_by_subject"]),
                "weak_topics_by_subject": decode_topics(record["weak_topics_by_subject"]),
                "improvement_notes": record["improvement_notes"] or "",
            }
        )
    return history


def build_summary(records: list[dict]) -> dict | None:
    if not records:
        return None

    latest = records[-1]
    sem1_total = sum(float(latest[column]) for column in SEM1_COLUMNS)
    pred_total = sum(float(latest[column]) for column in PRED_COLUMNS)

    predicted_delta = round(pred_total - sem1_total, 1)
    return {
        "sem1_total": round(sem1_total, 1),
        "pred_sem2_total": round(pred_total, 1),
        "projected_sem2_total": round(pred_total, 1),
        "sem1_percentage": round(sem1_total / len(SEM1_COLUMNS), 1),
        "pred_sem2_percentage": round(pred_total / len(PRED_COLUMNS), 1),
        "projected_sem2_percentage": round(pred_total / len(PRED_COLUMNS), 1),
        "predicted_delta_total": predicted_delta,
        "projected_delta_total": predicted_delta,
        "direction": "Improving" if predicted_delta >= 0 else "Needs attention",
        "entries_logged": len(records),
        "projection_note": "Sem 2 values are model-based projections, not guaranteed outcomes.",
    }


def build_recommendations(records: list[dict]) -> list[str]:
    if not records:
        return []

    latest = records[-1]
    weak_topics = decode_topics(latest["weak_topics_by_subject"])
    advice = []

    for subject in SUBJECTS:
        sem1 = float(latest[f"sem1_{subject}"])
        pred = float(latest[f"pred_sem2_{subject}"])
        label = SUBJECT_LABELS[subject]
        weak_count = len(weak_topics.get(subject, []))

        if weak_count > 0:
            advice.append(f"{label}: revise {weak_count} weak topic(s) before the next unit test.")
        elif sem1 < 45:
            advice.append(f"{label}: Sem 1 is low, prioritize fundamentals and weekly tests.")
        elif pred < sem1:
            advice.append(f"{label}: Projected dip in Sem 2, schedule targeted revision.")

    if not advice:
        advice.append("Sem 2 outlook is stable or improving across subjects. Keep revision consistency.")
    return advice


def aggregate_weak_topics(records: list[dict]) -> dict:
    per_subject = {subject: defaultdict(int) for subject in SUBJECTS}
    for record in records:
        weak_topics = decode_topics(record["weak_topics_by_subject"])
        for subject in SUBJECTS:
            for topic in weak_topics.get(subject, []):
                per_subject[subject][topic] += 1

    output = {}
    for subject in SUBJECTS:
        items = sorted(per_subject[subject].items(), key=lambda item: (-item[1], item[0].lower()))
        output[subject] = [{"topic": topic, "count": count} for topic, count in items]
    return output


def build_student_analytics(records: list[dict]) -> dict:
    if not records:
        return {
            "prediction_by_subject": [],
            "trend": [],
            "weak_topics_by_subject": {subject: [] for subject in SUBJECTS},
        }

    latest = records[-1]
    prediction_by_subject = []
    for subject in SUBJECTS:
        prediction_by_subject.append(
            {
                "subject": subject,
                "label": SUBJECT_LABELS[subject],
                "sem1": round(float(latest[f"sem1_{subject}"]), 1),
                "pred_sem2": round(float(latest[f"pred_sem2_{subject}"]), 1),
            }
        )

    trend = []
    for record in records:
        sem1_total = sum(float(record[column]) for column in SEM1_COLUMNS)
        pred_total = sum(float(record[column]) for column in PRED_COLUMNS)
        trend.append(
            {
                "recorded_at": record["recorded_at"],
                "sem1_total": round(sem1_total, 1),
                "pred_sem2_total": round(pred_total, 1),
            }
        )

    return {
        "prediction_by_subject": prediction_by_subject,
        "trend": trend,
        "weak_topics_by_subject": aggregate_weak_topics(records),
    }


def build_overall_analytics() -> dict:
    records = get_all_semester_records()
    if not records:
        return {
            "subjects": [{"key": subject, "label": SUBJECT_LABELS[subject]} for subject in SUBJECTS],
            "average_sem1_by_subject": {subject: 0 for subject in SUBJECTS},
            "average_pred_sem2_by_subject": {subject: 0 for subject in SUBJECTS},
            "direction_counts": {"improving": 0, "needs_attention": 0},
            "weak_topics_by_subject": {subject: [] for subject in SUBJECTS},
            "total_records": 0,
        }

    average_sem1_by_subject = {}
    average_pred_sem2_by_subject = {}
    improving = 0
    needs_attention = 0

    for subject in SUBJECTS:
        sem1_values = [float(record[f"sem1_{subject}"]) for record in records]
        pred_values = [float(record[f"pred_sem2_{subject}"]) for record in records]
        average_sem1_by_subject[subject] = round(sum(sem1_values) / len(sem1_values), 1)
        average_pred_sem2_by_subject[subject] = round(sum(pred_values) / len(pred_values), 1)

    for record in records:
        sem1_total = sum(float(record[column]) for column in SEM1_COLUMNS)
        pred_total = sum(float(record[column]) for column in PRED_COLUMNS)
        if pred_total >= sem1_total:
            improving += 1
        else:
            needs_attention += 1

    return {
        "subjects": [{"key": subject, "label": SUBJECT_LABELS[subject]} for subject in SUBJECTS],
        "average_sem1_by_subject": average_sem1_by_subject,
        "average_pred_sem2_by_subject": average_pred_sem2_by_subject,
        "direction_counts": {"improving": improving, "needs_attention": needs_attention},
        "weak_topics_by_subject": aggregate_weak_topics(records),
        "total_records": len(records),
    }


def build_student_payload(student: dict, records: list[dict]) -> dict:
    history = serialize_history(records)
    return {
        "student": {
            "roll_no": student["roll_no"] or "",
            "name": student["name"],
            "created_at": student["created_at"],
        },
        "summary": build_summary(records),
        "recommendations": build_recommendations(records),
        "projection_disclaimer": "Projected Sem 2 values are estimates derived from historical patterns.",
        "history": history,
        "latest_entry": history[0] if history else None,
    }


@app.get("/")
def overview():
    metrics = json.loads(METRICS_PATH.read_text(encoding="utf-8"))
    return render_template("overview.html", metrics=metrics, student_count=len(list_students()))


@app.get("/students")
def students_page():
    return render_template("students.html")


@app.get("/students/<roll_no>")
def student_page(roll_no: str):
    return render_template("student_detail.html", roll_no=roll_no)


@app.get("/api/metrics")
def metrics():
    return jsonify(json.loads(METRICS_PATH.read_text(encoding="utf-8")))


@app.get("/api/analytics/overall")
def overall_analytics():
    return jsonify(build_overall_analytics())


@app.get("/api/students")
def students():
    query = request.args.get("query", "")
    return jsonify({"students": [serialize_student_list_item(row) for row in list_students(query)]})


@app.get("/api/students/<roll_no>")
def student_detail(roll_no: str):
    student = get_student_by_roll(roll_no)
    if student is None:
        return jsonify({"error": "Student not found."}), 404

    records = get_semester_records(int(student["id"]))
    return jsonify(build_student_payload(student, records))


@app.get("/api/students/<roll_no>/analytics")
def student_analytics(roll_no: str):
    student = get_student_by_roll(roll_no)
    if student is None:
        return jsonify({"error": "Student not found."}), 404

    records = get_semester_records(int(student["id"]))
    return jsonify(build_student_analytics(records))


@app.post("/api/students/records")
def add_record():
    body = request.get_json(silent=True) or request.form.to_dict()
    try:
        student = resolve_student(body, allow_create=True)
        sem_payload = parse_semester_payload(body)
        insights = parse_insight_payload(body)
        predictions = predict_sem2(sem_payload)
    except (TypeError, KeyError, ValueError, json.JSONDecodeError) as exc:
        return jsonify({"error": str(exc)}), 400

    create_semester_record(int(student["id"]), {**sem_payload, **predictions, **insights})
    records = get_semester_records(int(student["id"]))
    return jsonify(build_student_payload(student, records)), 201


@app.put("/api/students/records/<int:record_id>")
def edit_record(record_id: int):
    body = request.get_json(silent=True) or request.form.to_dict()
    existing = get_semester_record(record_id)
    if existing is None:
        return jsonify({"error": "Record not found."}), 404

    try:
        student = resolve_student(body, allow_create=False)
        sem_payload = parse_semester_payload(body)
        insights = parse_insight_payload(body)
        predictions = predict_sem2(sem_payload)
    except (TypeError, KeyError, ValueError, json.JSONDecodeError) as exc:
        return jsonify({"error": str(exc)}), 400

    if int(existing["student_id"]) != int(student["id"]):
        return jsonify({"error": "Record does not belong to the selected student."}), 400

    update_semester_record(record_id, {**sem_payload, **predictions, **insights})
    records = get_semester_records(int(student["id"]))
    return jsonify(build_student_payload(student, records))


if __name__ == "__main__":
    app.run(debug=True)
