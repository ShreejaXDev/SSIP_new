"""Add composite performance indexes for dashboard, timetable, and report queries.

Revision ID: 0006_performance_indexes
Revises: 0005_timetable_mgmt
"""
from alembic import op
import sqlalchemy as sa

revision = "0006_performance_indexes"
down_revision = "0005_timetable_mgmt"
branch_labels = None
depends_on = None

INDEX_SPECS = [
    ("ix_student_division_active", "students", ["division_id", "is_active"]),
    ("ix_face_consent_student_recorded", "student_face_consents", ["student_id", "recorded_at"]),
    ("ix_assignment_academic_year", "faculty_subject_assignments", ["academic_year_id"]),
    ("ix_timetable_division_active", "timetable_entries", ["division_id", "active"]),
    ("ix_timetable_faculty_active", "timetable_entries", ["faculty_id", "active"]),
    ("ix_lecture_subject_id", "lecture_sessions", ["subject_id"]),
    ("ix_lecture_faculty_status_sched", "lecture_sessions", ["faculty_id", "status", "scheduled_at"]),
    ("ix_lecture_division_sched", "lecture_sessions", ["division_id", "scheduled_at"]),
    ("ix_attendance_session_status", "attendance_records", ["lecture_session_id", "status"]),
]


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    existing_by_table: dict[str, set[str]] = {}
    for index_name, table_name, columns in INDEX_SPECS:
        if table_name not in existing_by_table:
            existing_by_table[table_name] = {idx["name"] for idx in inspector.get_indexes(table_name)}
        if index_name not in existing_by_table[table_name]:
            op.create_index(index_name, table_name, columns)


def downgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    existing_by_table: dict[str, set[str]] = {}
    for index_name, table_name, _ in reversed(INDEX_SPECS):
        if table_name not in existing_by_table:
            existing_by_table[table_name] = {idx["name"] for idx in inspector.get_indexes(table_name)}
        if index_name in existing_by_table[table_name]:
            op.drop_index(index_name, table_name=table_name)
