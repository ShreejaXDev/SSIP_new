"""Create the first Admin account interactively using the configured DATABASE_URL."""

from getpass import getpass

from sqlalchemy import select

from app.database import SessionLocal
from app.models import Role, User
from app.security import hash_password


def main() -> None:
    email = input("Admin email: ").strip().lower()
    full_name = input("Admin full name: ").strip()
    password = getpass("Password (minimum 12 characters): ")
    confirmation = getpass("Confirm password: ")
    if len(password) < 12 or password != confirmation:
        raise SystemExit("Password must be at least 12 characters and both entries must match.")
    if not email or not full_name:
        raise SystemExit("Email and full name are required.")

    with SessionLocal() as db:
        if db.scalar(select(User.id).where(User.email == email)):
            raise SystemExit("An account with that email already exists.")
        user = User(email=email, full_name=full_name, role=Role.ADMIN, password_hash=hash_password(password))
        db.add(user)
        db.commit()
    print("Admin account created.")


if __name__ == "__main__":
    main()
