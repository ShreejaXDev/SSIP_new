"""Seed default role accounts (Admin, HOD, Faculty) for local/demo login."""

from sqlalchemy import select

from app.database import SessionLocal
from app.models import Department, Faculty, HOD, Role, User
from app.security import hash_password

DEMO_ACCOUNTS = [
    ("admin@charusat.ac.in", "admin@123", Role.ADMIN, "CHARUSAT Admin", None),
    ("hod@charusat.ac.in", "hod@123", Role.HOD, "CHARUSAT HOD", "HOD-001"),
    ("faculty@charusat.ac.in", "faculty@123", Role.FACULTY, "CHARUSAT Faculty", "FAC-001"),
]


def _get_or_create_department(db) -> Department:
    dept = db.scalar(select(Department).where(Department.is_active.is_(True)).limit(1))
    if dept is None:
        dept = db.scalar(select(Department).where(Department.code == "CE"))
    if dept is None:
        dept = Department(code="CE", name="Computer Engineering", is_active=True)
        db.add(dept)
        db.flush()
    return dept


def main() -> None:
    with SessionLocal() as db:
        dept = _get_or_create_department(db)

        for email, password, role, full_name, employee_id in DEMO_ACCOUNTS:
            user = db.scalar(select(User).where(User.email == email))
            if user is None:
                user = User(
                    email=email,
                    full_name=full_name,
                    role=role,
                    password_hash=hash_password(password),
                    is_active=True,
                )
                db.add(user)
                db.flush()
            else:
                user.role = role
                user.full_name = full_name
                user.password_hash = hash_password(password)
                user.is_active = True

            if role == Role.HOD and db.scalar(select(HOD).where(HOD.user_id == user.id)) is None:
                db.add(HOD(user_id=user.id, department_id=dept.id, employee_id=employee_id, designation="Head of Department"))
            elif role == Role.FACULTY and db.scalar(select(Faculty).where(Faculty.user_id == user.id)) is None:
                db.add(Faculty(user_id=user.id, department_id=dept.id, employee_id=employee_id))

        db.commit()
    print(f"Seeded Admin, HOD, and Faculty accounts (department: {dept.code} - {dept.name}).")


if __name__ == "__main__":
    main()
