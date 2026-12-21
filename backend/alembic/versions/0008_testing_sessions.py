"""Add lecture_sessions.session_type and testing_recognition_events table.

Revision ID: 0008_testing_sessions
Revises: 0007_student_face_enrollment
"""
from alembic import op
import sqlalchemy as sa

revision = "0008_testing_sessions"
down_revision = "0007_student_face_enrollment"
branch_labels = None
depends_on = None


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)

    session_cols = {col["name"] for col in inspector.get_columns("lecture_sessions")}
    if "session_type" not in session_cols:
        op.add_column(
            "lecture_sessions",
            sa.Column("session_type", sa.String(24), nullable=False, server_default="scheduled"),
        )
    session_indexes = {idx["name"] for idx in inspector.get_indexes("lecture_sessions")}
    if "ix_lecture_sessions_session_type" not in session_indexes:
        op.create_index("ix_lecture_sessions_session_type", "lecture_sessions", ["session_type"])

    tables = set(inspector.get_table_names())
    if "testing_recognition_events" not in tables:
        op.create_table(
            "testing_recognition_events",
            sa.Column("id", sa.Uuid(), primary_key=True),
            sa.Column(
                "lecture_session_id",
                sa.Uuid(),
                sa.ForeignKey("lecture_sessions.id", ondelete="CASCADE"),
                nullable=False,
            ),
            sa.Column(
                "student_id",
                sa.Uuid(),
                sa.ForeignKey("students.id", ondelete="SET NULL"),
                nullable=True,
            ),
            sa.Column("observed_at", sa.DateTime(timezone=True), nullable=False),
            sa.Column("status", sa.String(32), nullable=False, server_default="unknown"),
            sa.Column("confidence", sa.Float(), nullable=True),
            sa.Column("runner_up_gap", sa.Float(), nullable=True),
            sa.Column("face_detected", sa.Boolean(), nullable=False, server_default=sa.true()),
            sa.Column("face_count", sa.Integer(), nullable=False, server_default="1"),
            sa.Column("engagement_category", sa.String(32), nullable=True),
            sa.Column("engagement_confidence", sa.Float(), nullable=True),
            sa.Column("indicators_json", sa.Text(), nullable=False, server_default="{}"),
        )
        op.create_index(
            "ix_testing_recognition_events_lecture_session_id",
            "testing_recognition_events",
            ["lecture_session_id"],
        )
        op.create_index(
            "ix_testing_recognition_events_student_id",
            "testing_recognition_events",
            ["student_id"],
        )
        op.create_index(
            "ix_testing_recognition_events_observed_at",
            "testing_recognition_events",
            ["observed_at"],
        )


def downgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    if "testing_recognition_events" in inspector.get_table_names():
        op.drop_table("testing_recognition_events")
    session_indexes = {idx["name"] for idx in inspector.get_indexes("lecture_sessions")}
    if "ix_lecture_sessions_session_type" in session_indexes:
        op.drop_index("ix_lecture_sessions_session_type", table_name="lecture_sessions")
    session_cols = {col["name"] for col in inspector.get_columns("lecture_sessions")}
    if "session_type" in session_cols:
        op.drop_column("lecture_sessions", "session_type")
