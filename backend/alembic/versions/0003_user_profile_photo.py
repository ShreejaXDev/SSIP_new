"""Add profile photo URL to user account.

Revision ID: 0003_user_profile
Revises: 0002_admin_profiles
"""
from alembic import op
import sqlalchemy as sa

revision = "0003_user_profile"
down_revision = "0002_admin_profiles"
branch_labels = None
depends_on = None


def upgrade() -> None:
    columns = {column["name"] for column in sa.inspect(op.get_bind()).get_columns("users")}
    if "profile_photo_url" not in columns:
        op.add_column("users", sa.Column("profile_photo_url", sa.String(500), nullable=True))


def downgrade() -> None:
    columns = {column["name"] for column in sa.inspect(op.get_bind()).get_columns("users")}
    if "profile_photo_url" in columns:
        op.drop_column("users", "profile_photo_url")
