"""Add faculty abbreviations, batches, and timetable lecture metadata.

Revision ID: 0005_timetable_mgmt
Revises: 0004_lecture_session
"""
from alembic import op
import sqlalchemy as sa

revision = "0005_timetable_mgmt"
down_revision = "0004_lecture_session"
branch_labels = None
depends_on = None


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    faculty_cols = {column["name"] for column in inspector.get_columns("faculty")}
    if "abbreviation" not in faculty_cols:
        op.add_column("faculty", sa.Column("abbreviation", sa.String(20), nullable=True))
        op.create_index("ix_faculty_abbreviation", "faculty", ["abbreviation"])
    if "designation" not in faculty_cols:
        op.add_column("faculty", sa.Column("designation", sa.String(120), nullable=True))
    hod_cols = {column["name"] for column in inspector.get_columns("hods")}
    if "abbreviation" not in hod_cols:
        op.add_column("hods", sa.Column("abbreviation", sa.String(20), nullable=True))
        op.create_index("ix_hods_abbreviation", "hods", ["abbreviation"])
    tables = set(inspector.get_table_names())
    if "batches" not in tables:
        op.create_table(
            "batches",
            sa.Column("id", sa.Uuid(), primary_key=True),
            sa.Column("division_id", sa.Uuid(), sa.ForeignKey("divisions.id", ondelete="CASCADE"), nullable=False),
            sa.Column("name", sa.String(20), nullable=False),
            sa.UniqueConstraint("division_id", "name", name="uq_batch_in_division"),
        )
        op.create_index("ix_batches_division_id", "batches", ["division_id"])
    timetable_cols = {column["name"]: column for column in inspector.get_columns("timetable_entries")}
    if "lecture_type" not in timetable_cols:
        op.add_column("timetable_entries", sa.Column("lecture_type", sa.String(24), nullable=False, server_default="theory"))
    if "batch" not in timetable_cols:
        op.add_column("timetable_entries", sa.Column("batch", sa.String(40), nullable=True))
    if "effective_from" not in timetable_cols:
        op.add_column("timetable_entries", sa.Column("effective_from", sa.Date(), nullable=True))
    if "notes" not in timetable_cols:
        op.add_column("timetable_entries", sa.Column("notes", sa.Text(), nullable=True))
    faculty_fk = timetable_cols.get("faculty_id")
    if faculty_fk and not faculty_fk.get("nullable", True):
        op.alter_column("timetable_entries", "faculty_id", existing_type=sa.Uuid(), nullable=True)


def downgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    timetable_cols = {column["name"] for column in inspector.get_columns("timetable_entries")}
    for name in ("notes", "effective_from", "batch", "lecture_type"):
        if name in timetable_cols:
            op.drop_column("timetable_entries", name)
    if "batches" in inspector.get_table_names():
        op.drop_table("batches")
    faculty_cols = {column["name"] for column in inspector.get_columns("faculty")}
    if "designation" in faculty_cols:
        op.drop_column("faculty", "designation")
    if "abbreviation" in faculty_cols:
        op.drop_index("ix_faculty_abbreviation", table_name="faculty")
        op.drop_column("faculty", "abbreviation")
    hod_cols = {column["name"] for column in inspector.get_columns("hods")}
    if "abbreviation" in hod_cols:
        op.drop_index("ix_hods_abbreviation", table_name="hods")
        op.drop_column("hods", "abbreviation")
