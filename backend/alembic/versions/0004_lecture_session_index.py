"""Prevent duplicate session starts for the same timetable slot.

Revision ID: 0004_lecture_session
Revises: 0003_user_profile
"""
from alembic import op
import sqlalchemy as sa

revision = "0004_lecture_session"
down_revision = "0003_user_profile"
branch_labels = None
depends_on = None


def upgrade() -> None:
    names = {index["name"] for index in sa.inspect(op.get_bind()).get_indexes("lecture_sessions")}
    if "uq_lecture_timetable_schedule" not in names:
        op.create_index("uq_lecture_timetable_schedule", "lecture_sessions", ["timetable_entry_id", "scheduled_at"], unique=True)


def downgrade() -> None:
    names = {index["name"] for index in sa.inspect(op.get_bind()).get_indexes("lecture_sessions")}
    if "uq_lecture_timetable_schedule" in names:
        op.drop_index("uq_lecture_timetable_schedule", table_name="lecture_sessions")
