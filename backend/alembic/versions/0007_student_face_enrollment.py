"""Add student batch reference, face enrollment status, and embedding metadata.

Revision ID: 0007_student_face_enrollment
Revises: 0006_performance_indexes
"""
from alembic import op
import sqlalchemy as sa

revision = "0007_student_face_enrollment"
down_revision = "0006_performance_indexes"
branch_labels = None
depends_on = None


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)

    student_cols = {col["name"] for col in inspector.get_columns("students")}
    if "batch_id" not in student_cols:
        op.add_column("students", sa.Column("batch_id", sa.Uuid(), nullable=True))
        if bind.dialect.name != "sqlite":
            op.create_foreign_key(
                "fk_students_batch_id",
                "students",
                "batches",
                ["batch_id"],
                ["id"],
                ondelete="SET NULL",
            )
    student_indexes = {idx["name"] for idx in inspector.get_indexes("students")}
    if "ix_students_batch_id" not in student_indexes:
        op.create_index("ix_students_batch_id", "students", ["batch_id"])
    if "face_enrollment_status" not in student_cols:
        op.add_column(
            "students",
            sa.Column("face_enrollment_status", sa.String(32), nullable=False, server_default="not_enrolled"),
        )

    emb_cols = {col["name"] for col in inspector.get_columns("student_face_embeddings")}
    if "sample_count" not in emb_cols:
        op.add_column(
            "student_face_embeddings",
            sa.Column("sample_count", sa.Integer(), nullable=False, server_default="1"),
        )
    if "quality_score" not in emb_cols:
        op.add_column("student_face_embeddings", sa.Column("quality_score", sa.Float(), nullable=True))
    if "enrolled_by_user_id" not in emb_cols:
        op.add_column("student_face_embeddings", sa.Column("enrolled_by_user_id", sa.Uuid(), nullable=True))
        if bind.dialect.name != "sqlite":
            op.create_foreign_key(
                "fk_face_emb_enrolled_by",
                "student_face_embeddings",
                "users",
                ["enrolled_by_user_id"],
                ["id"],
                ondelete="SET NULL",
            )
    if "created_at" not in emb_cols:
        op.add_column(
            "student_face_embeddings",
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=True),
        )
    if "updated_at" not in emb_cols:
        op.add_column(
            "student_face_embeddings",
            sa.Column("updated_at", sa.DateTime(timezone=True), nullable=True),
        )


def downgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    emb_cols = {col["name"] for col in inspector.get_columns("student_face_embeddings")}
    for name in ("updated_at", "created_at", "enrolled_by_user_id", "quality_score", "sample_count"):
        if name in emb_cols:
            op.drop_column("student_face_embeddings", name)
    student_indexes = {idx["name"] for idx in inspector.get_indexes("students")}
    if "ix_students_batch_id" in student_indexes:
        op.drop_index("ix_students_batch_id", table_name="students")
    student_cols = {col["name"] for col in inspector.get_columns("students")}
    if "face_enrollment_status" in student_cols:
        op.drop_column("students", "face_enrollment_status")
    if "batch_id" in student_cols:
        op.drop_column("students", "batch_id")
