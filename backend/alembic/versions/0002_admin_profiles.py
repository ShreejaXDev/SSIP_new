"""Add Admin registration profile fields and face consent audit.

Revision ID: 0002_admin_profiles
Revises: 0001_phase2
"""
from alembic import op
import sqlalchemy as sa

revision = "0002_admin_profiles"
down_revision = "0001_phase2"
branch_labels = None
depends_on = None


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    for table, fields in {
        "faculty": [
            ("degree", sa.String(120)), ("institution", sa.String(160)),
            ("profile_photo_url", sa.String(500)), ("contact_number", sa.String(40)),
            ("gender", sa.String(40)), ("date_of_birth", sa.Date()), ("address", sa.Text()),
        ],
        "hods": [
            ("qualification", sa.String(120)), ("specialization", sa.String(120)),
            ("experience_years", sa.Integer()), ("profile_photo_url", sa.String(500)),
            ("contact_number", sa.String(40)), ("gender", sa.String(40)),
            ("date_of_birth", sa.Date()), ("address", sa.Text()),
        ],
        "students": [
            ("profile_photo_url", sa.String(500)), ("contact_number", sa.String(40)),
            ("date_of_birth", sa.Date()),
        ],
    }.items():
        present = {column["name"] for column in inspector.get_columns(table)}
        for name, column_type in fields:
            if name not in present:
                op.add_column(table, sa.Column(name, column_type, nullable=True))
    if "student_face_consents" not in inspector.get_table_names():
        op.create_table(
            "student_face_consents",
            sa.Column("id", sa.Uuid(), nullable=False),
            sa.Column("student_id", sa.Uuid(), nullable=False),
            sa.Column("recorded_by_user_id", sa.Uuid(), nullable=True),
            sa.Column("consent_given", sa.Boolean(), nullable=False),
            sa.Column("recorded_at", sa.DateTime(timezone=True), nullable=False),
            sa.ForeignKeyConstraint(["student_id"], ["students.id"], ondelete="CASCADE"),
            sa.ForeignKeyConstraint(["recorded_by_user_id"], ["users.id"], ondelete="SET NULL"),
            sa.PrimaryKeyConstraint("id"),
        )
    index_names = {index["name"] for index in sa.inspect(bind).get_indexes("student_face_consents")}
    if "ix_student_face_consents_student_id" not in index_names:
        op.create_index("ix_student_face_consents_student_id", "student_face_consents", ["student_id"])


def downgrade() -> None:
    op.drop_index("ix_student_face_consents_student_id", table_name="student_face_consents")
    op.drop_table("student_face_consents")
    for table, fields in {
        "faculty": ["degree", "institution", "profile_photo_url", "contact_number", "gender", "date_of_birth", "address"],
        "hods": ["qualification", "specialization", "experience_years", "profile_photo_url", "contact_number", "gender", "date_of_birth", "address"],
        "students": ["profile_photo_url", "contact_number", "date_of_birth"],
    }.items():
        for name in reversed(fields):
            op.drop_column(table, name)
