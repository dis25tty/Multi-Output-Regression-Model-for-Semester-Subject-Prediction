from __future__ import annotations

import sqlite3
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent
DATA_DIR = BASE_DIR / "data"
DB_PATH = DATA_DIR / "student_tracker.db"


def get_connection() -> sqlite3.Connection:
    DATA_DIR.mkdir(exist_ok=True)
    connection = sqlite3.connect(DB_PATH)
    connection.row_factory = sqlite3.Row
    connection.execute("PRAGMA foreign_keys = ON")
    return connection


def ensure_column(
    connection: sqlite3.Connection,
    table_name: str,
    column_name: str,
    column_definition: str,
) -> None:
    rows = connection.execute(f"PRAGMA table_info({table_name})").fetchall()
    existing_columns = {row[1] for row in rows}
    if column_name not in existing_columns:
        connection.execute(
            f"ALTER TABLE {table_name} ADD COLUMN {column_name} {column_definition}"
        )


def init_db() -> None:
    with get_connection() as connection:
        connection.executescript(
            """
            CREATE TABLE IF NOT EXISTS students (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                roll_no TEXT UNIQUE,
                name TEXT NOT NULL,
                created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
            );

            CREATE TABLE IF NOT EXISTS semester_records (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                student_id INTEGER NOT NULL,
                sem1_math REAL NOT NULL,
                sem1_science REAL NOT NULL,
                sem1_english REAL NOT NULL,
                sem1_social_science REAL NOT NULL,
                sem1_computer_science REAL NOT NULL,
                sem1_hindi REAL NOT NULL,
                pred_sem2_math REAL NOT NULL,
                pred_sem2_science REAL NOT NULL,
                pred_sem2_english REAL NOT NULL,
                pred_sem2_social_science REAL NOT NULL,
                pred_sem2_computer_science REAL NOT NULL,
                pred_sem2_hindi REAL NOT NULL,
                actual_sem2_math REAL,
                actual_sem2_science REAL,
                actual_sem2_english REAL,
                actual_sem2_social_science REAL,
                actual_sem2_computer_science REAL,
                actual_sem2_hindi REAL,
                strong_topics_by_subject TEXT NOT NULL DEFAULT '{}',
                weak_topics_by_subject TEXT NOT NULL DEFAULT '{}',
                improvement_notes TEXT NOT NULL DEFAULT '',
                recorded_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY(student_id) REFERENCES students(id) ON DELETE CASCADE
            );

            CREATE INDEX IF NOT EXISTS idx_students_name ON students(name);
            CREATE INDEX IF NOT EXISTS idx_semester_records_student_id ON semester_records(student_id);
            """
        )

        # Migration for existing databases created before topic tracking fields.
        ensure_column(
            connection,
            "semester_records",
            "strong_topics_by_subject",
            "TEXT NOT NULL DEFAULT '{}'",
        )
        ensure_column(
            connection,
            "semester_records",
            "weak_topics_by_subject",
            "TEXT NOT NULL DEFAULT '{}'",
        )
        ensure_column(
            connection,
            "semester_records",
            "improvement_notes",
            "TEXT NOT NULL DEFAULT ''",
        )
        # Forward-compatible columns for future projected-vs-actual comparisons.
        ensure_column(connection, "semester_records", "actual_sem2_math", "REAL")
        ensure_column(connection, "semester_records", "actual_sem2_science", "REAL")
        ensure_column(connection, "semester_records", "actual_sem2_english", "REAL")
        ensure_column(connection, "semester_records", "actual_sem2_social_science", "REAL")
        ensure_column(connection, "semester_records", "actual_sem2_computer_science", "REAL")
        ensure_column(connection, "semester_records", "actual_sem2_hindi", "REAL")


def list_students(query: str = "") -> list[sqlite3.Row]:
    wildcard = f"%{query.strip()}%"
    with get_connection() as connection:
        rows = connection.execute(
            """
            SELECT
                students.id,
                students.roll_no,
                students.name,
                students.created_at,
                COUNT(semester_records.id) AS entries_logged,
                MAX(semester_records.recorded_at) AS last_recorded_at
            FROM students
            LEFT JOIN semester_records ON semester_records.student_id = students.id
            WHERE
                ? = ''
                OR students.roll_no LIKE ?
                OR students.name LIKE ?
            GROUP BY students.id
            ORDER BY last_recorded_at IS NULL, last_recorded_at DESC, students.name COLLATE NOCASE ASC
            """,
            (query.strip(), wildcard, wildcard),
        ).fetchall()
    return rows


def get_student_by_roll(roll_no: str) -> sqlite3.Row | None:
    with get_connection() as connection:
        row = connection.execute(
            "SELECT * FROM students WHERE roll_no = ?",
            (roll_no,),
        ).fetchone()
    return row


def create_student(roll_no: str, name: str) -> sqlite3.Row:
    with get_connection() as connection:
        cursor = connection.execute(
            "INSERT INTO students (roll_no, name) VALUES (?, ?)",
            (roll_no, name),
        )
        student_id = cursor.lastrowid
        row = connection.execute(
            "SELECT * FROM students WHERE id = ?",
            (student_id,),
        ).fetchone()
    return row


def update_student_name(student_id: int, name: str) -> sqlite3.Row:
    with get_connection() as connection:
        connection.execute(
            "UPDATE students SET name = ? WHERE id = ?",
            (name, student_id),
        )
        row = connection.execute(
            "SELECT * FROM students WHERE id = ?",
            (student_id,),
        ).fetchone()
    return row


def get_semester_record(record_id: int) -> sqlite3.Row | None:
    with get_connection() as connection:
        row = connection.execute(
            "SELECT * FROM semester_records WHERE id = ?",
            (record_id,),
        ).fetchone()
    return row


def create_semester_record(student_id: int, payload: dict) -> sqlite3.Row:
    with get_connection() as connection:
        cursor = connection.execute(
            """
            INSERT INTO semester_records (
                student_id,
                sem1_math,
                sem1_science,
                sem1_english,
                sem1_social_science,
                sem1_computer_science,
                sem1_hindi,
                pred_sem2_math,
                pred_sem2_science,
                pred_sem2_english,
                pred_sem2_social_science,
                pred_sem2_computer_science,
                pred_sem2_hindi,
                strong_topics_by_subject,
                weak_topics_by_subject,
                improvement_notes
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                student_id,
                payload["sem1_math"],
                payload["sem1_science"],
                payload["sem1_english"],
                payload["sem1_social_science"],
                payload["sem1_computer_science"],
                payload["sem1_hindi"],
                payload["pred_sem2_math"],
                payload["pred_sem2_science"],
                payload["pred_sem2_english"],
                payload["pred_sem2_social_science"],
                payload["pred_sem2_computer_science"],
                payload["pred_sem2_hindi"],
                payload["strong_topics_by_subject"],
                payload["weak_topics_by_subject"],
                payload["improvement_notes"],
            ),
        )
        record_id = cursor.lastrowid
        row = connection.execute(
            "SELECT * FROM semester_records WHERE id = ?",
            (record_id,),
        ).fetchone()
    return row


def update_semester_record(record_id: int, payload: dict) -> sqlite3.Row | None:
    with get_connection() as connection:
        connection.execute(
            """
            UPDATE semester_records
            SET
                sem1_math = ?,
                sem1_science = ?,
                sem1_english = ?,
                sem1_social_science = ?,
                sem1_computer_science = ?,
                sem1_hindi = ?,
                pred_sem2_math = ?,
                pred_sem2_science = ?,
                pred_sem2_english = ?,
                pred_sem2_social_science = ?,
                pred_sem2_computer_science = ?,
                pred_sem2_hindi = ?,
                strong_topics_by_subject = ?,
                weak_topics_by_subject = ?,
                improvement_notes = ?
            WHERE id = ?
            """,
            (
                payload["sem1_math"],
                payload["sem1_science"],
                payload["sem1_english"],
                payload["sem1_social_science"],
                payload["sem1_computer_science"],
                payload["sem1_hindi"],
                payload["pred_sem2_math"],
                payload["pred_sem2_science"],
                payload["pred_sem2_english"],
                payload["pred_sem2_social_science"],
                payload["pred_sem2_computer_science"],
                payload["pred_sem2_hindi"],
                payload["strong_topics_by_subject"],
                payload["weak_topics_by_subject"],
                payload["improvement_notes"],
                record_id,
            ),
        )
        row = connection.execute(
            "SELECT * FROM semester_records WHERE id = ?",
            (record_id,),
        ).fetchone()
    return row


def get_semester_records(student_id: int) -> list[sqlite3.Row]:
    with get_connection() as connection:
        rows = connection.execute(
            """
            SELECT *
            FROM semester_records
            WHERE student_id = ?
            ORDER BY recorded_at ASC, id ASC
            """,
            (student_id,),
        ).fetchall()
    return rows


def get_all_semester_records() -> list[sqlite3.Row]:
    with get_connection() as connection:
        rows = connection.execute(
            """
            SELECT *
            FROM semester_records
            ORDER BY recorded_at ASC, id ASC
            """
        ).fetchall()
    return rows
