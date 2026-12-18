from datetime import date

from app.models import (AcademicYear, AuditLog, Department, Division, Faculty,
                        FacultySubjectAssignment, HOD, Role, Semester, Subject, User)
from app.core.config import Settings
from pydantic import ValidationError
from app.security import hash_password


def auth(client, email, password):
    result = client.post("/api/auth/login", json={"email": email, "password": password})
    assert result.status_code == 200
    return {"Authorization": f"Bearer {result.json()['access_token']}"}


def test_health_and_protected_route(client):
    api, _ = client
    response = api.get("/api/health")
    assert response.status_code == 200
    assert response.json()["status"] == "ok"
    assert api.get("/api/auth/me").status_code == 401


def test_login_and_admin_department_management(client):
    api, factory = client
    with factory() as db:
        db.add(User(email="admin@example.com", password_hash=hash_password("correct horse battery staple"), full_name="System Admin", role=Role.ADMIN))
        db.commit()
    headers = auth(api, "admin@example.com", "correct horse battery staple")
    assert api.get("/api/auth/me", headers=headers).json()["role"] == "admin"
    created = api.post("/api/departments", headers=headers, json={"code": "CSE", "name": "Computer Science"})
    assert created.status_code == 201
    assert api.get("/api/departments", headers=headers).json()[0]["code"] == "CSE"
    with factory() as db:
        assert db.query(AuditLog).filter_by(action="department.created").count() == 1


def test_hod_department_scope_and_admin_only_write(client):
    api, factory = client
    with factory() as db:
        own = Department(code="CSE", name="Computer Science")
        other = Department(code="ECE", name="Electronics")
        db.add_all([own, other])
        db.flush()
        hod_user = User(email="hod@example.com", password_hash=hash_password("department-password"), full_name="Department HOD", role=Role.HOD)
        db.add(hod_user)
        db.flush()
        db.add(HOD(user_id=hod_user.id, department_id=own.id, employee_id="HOD-01"))
        db.commit()
    headers = auth(api, "hod@example.com", "department-password")
    depts = api.get("/api/departments", headers=headers)
    assert depts.status_code == 200
    assert [row["code"] for row in depts.json()] == ["CSE"]
    assert api.post("/api/departments", headers=headers, json={"code": "ME", "name": "Mechanical"}).status_code == 403


def test_invalid_login_is_rejected(client):
    api, _ = client
    response = api.post("/api/auth/login", json={"email": "nobody@example.com", "password": "wrong"})
    assert response.status_code == 401


def test_admin_can_update_own_profile_and_change_password(client):
    api, factory = client
    with factory() as db:
        db.add(User(email="admin-profile@example.com", password_hash=hash_password("starting-password"), full_name="Admin Profile", role=Role.ADMIN))
        db.commit()
    headers = auth(api, "admin-profile@example.com", "starting-password")
    updated = api.patch("/api/auth/profile", headers=headers, json={"full_name": "Admin Updated", "profile_photo_url": "https://example.org/profile.png"})
    assert updated.status_code == 200
    assert updated.json()["full_name"] == "Admin Updated"
    assert api.post("/api/auth/change-password", headers=headers, json={"current_password": "wrong", "new_password": "replacement-password"}).status_code == 400
    assert api.post("/api/auth/change-password", headers=headers, json={"current_password": "starting-password", "new_password": "replacement-password"}).status_code == 204
    assert api.post("/api/auth/login", json={"email": "admin-profile@example.com", "password": "starting-password"}).status_code == 401
    assert api.post("/api/auth/login", json={"email": "admin-profile@example.com", "password": "replacement-password"}).status_code == 200


def test_faculty_timetable_is_scoped_and_conflicts_are_rejected(client):
    api, factory = client
    with factory() as db:
        department = Department(code="CSE", name="Computer Science")
        year = AcademicYear(label="2026-27", starts_on=date(2026, 6, 1), ends_on=date(2027, 5, 31), is_current=True)
        semester = Semester(number=6, name="Semester 6")
        user = User(email="faculty@example.com", password_hash=hash_password("faculty-password"), full_name="Faculty One", role=Role.FACULTY)
        db.add_all([department, year, semester, user])
        db.flush()
        division = Division(department_id=department.id, academic_year_id=year.id, semester_id=semester.id, name="A")
        faculty = Faculty(user_id=user.id, department_id=department.id, employee_id="FAC-01")
        subject = Subject(department_id=department.id, code="AI601", name="AI Systems")
        db.add_all([division, faculty, subject])
        db.flush()
        db.add(FacultySubjectAssignment(faculty_id=faculty.id, subject_id=subject.id, division_id=division.id, academic_year_id=year.id))
        db.commit()
        ids = (str(faculty.id), str(subject.id), str(division.id), str(year.id))
    headers = auth(api, "faculty@example.com", "faculty-password")
    faculty_id, subject_id, division_id, year_id = ids
    slot = {"faculty_id": faculty_id, "subject_id": subject_id, "division_id": division_id, "academic_year_id": year_id, "day_of_week": 1, "starts_at": "09:00:00", "ends_at": "10:00:00"}
    created = api.post("/api/timetable", headers=auth(api, "faculty@example.com", "faculty-password"), json=slot)
    assert created.status_code == 403  # Faculty cannot edit the timetable.
    admin, factory = client
    with factory() as db:
        db.add(User(email="admin2@example.com", password_hash=hash_password("admin-password"), full_name="Admin Two", role=Role.ADMIN))
        db.commit()
    admin_headers = auth(api, "admin2@example.com", "admin-password")
    created = api.post("/api/timetable", headers=admin_headers, json=slot)
    assert created.status_code == 201
    assert api.get("/api/timetable", headers=headers).json()[0]["subject_id"] == subject_id
    overlap = {**slot, "starts_at": "09:30:00", "ends_at": "10:30:00"}
    assert api.post("/api/timetable", headers=admin_headers, json=overlap).status_code == 409
    entry_id = created.json()["id"]
    assert api.delete(f"/api/timetable/{entry_id}", headers=admin_headers).status_code == 204
    assert api.get("/api/timetable", headers=headers).json() == []


def test_admin_user_provision_edit_and_deactivation(client):
    api, factory = client
    with factory() as db:
        department = Department(code="CSE", name="Computer Science")
        admin = User(email="root@example.com", password_hash=hash_password("root-password"), full_name="Root", role=Role.ADMIN)
        db.add_all([department, admin])
        db.commit()
        department_id = str(department.id)
        admin_id = str(admin.id)
    headers = auth(api, "root@example.com", "root-password")
    created = api.post("/api/users", headers=headers, json={"email": "new@example.com", "password": "long-secure-password", "full_name": "New Faculty", "role": "faculty", "department_id": department_id, "employee_id": "F-20"})
    assert created.status_code == 201
    user_id = created.json()["id"]
    assert api.get("/api/users", headers=headers, params={"role": "faculty"}).json()[0]["id"] == user_id
    assert api.patch(f"/api/users/{user_id}", headers=headers, json={"full_name": "Updated Faculty"}).json()["full_name"] == "Updated Faculty"
    assert api.patch(f"/api/users/{user_id}", headers=headers, json={"is_active": False}).status_code == 200
    assert api.post("/api/auth/login", json={"email": "new@example.com", "password": "long-secure-password"}).status_code == 401
    assert api.patch(f"/api/users/{admin_id}", headers=headers, json={"is_active": False}).status_code == 403


def test_production_settings_reject_development_defaults():
    try:
        Settings(app_env="production")
    except ValidationError:
        pass
    else:
        raise AssertionError("Production must reject SQLite and the local JWT key")


def test_admin_registration_student_consent_and_dashboard(client):
    api, factory = client
    with factory() as db:
        department = Department(code="CSE", name="Computer Science")
        year = AcademicYear(label="2027-28", starts_on=date(2027, 6, 1), ends_on=date(2028, 5, 31), is_current=True)
        semester = Semester(number=4, name="Semester 4")
        admin = User(email="admin3@example.com", password_hash=hash_password("admin-password-3"), full_name="Admin Three", role=Role.ADMIN)
        db.add_all([department, year, semester, admin])
        db.flush()
        division = Division(department_id=department.id, academic_year_id=year.id, semester_id=semester.id, name="B")
        db.add(division)
        db.commit()
        department_id, division_id = str(department.id), str(division.id)
    headers = auth(api, "admin3@example.com", "admin-password-3")
    faculty = api.post("/api/admin/faculty", headers=headers, json={"full_name": "Faculty Two", "email": "f2@example.com", "password": "faculty-password-2", "employee_id": "F-2", "department_id": department_id, "qualification": "MTech", "degree": "MTech", "specialization": "AI", "institution": "Institute", "experience_years": 3})
    assert faculty.status_code == 201, faculty.text
    duplicate_faculty = api.post("/api/admin/faculty", headers=headers, json={"full_name": "Duplicate", "email": "f2@example.com", "password": "faculty-password-2", "employee_id": "F-3", "department_id": department_id})
    assert duplicate_faculty.status_code == 409
    hod = api.post("/api/admin/hods", headers=headers, json={"full_name": "HOD Two", "email": "h2@example.com", "password": "hod-password-2", "employee_id": "H-2", "department_id": department_id, "designation": "Professor"})
    assert hod.status_code == 201, hod.text
    student = api.post("/api/students", headers=headers, json={"full_name": "Student Two", "enrollment_number": "EN-02", "roll_number": "2", "division_id": division_id})
    assert student.status_code == 201, student.text
    duplicate_student = api.post("/api/students", headers=headers, json={"full_name": "Duplicate", "enrollment_number": "EN-02", "roll_number": "3", "division_id": division_id})
    assert duplicate_student.status_code == 409
    student_id = student.json()["id"]
    assert student.json()["face_enrollment_status"] == "not_enrolled"
    consent = api.post(f"/api/students/{student_id}/face-consent", headers=headers, json={"consent_given": True})
    assert consent.status_code == 201
    assert api.get("/api/students", headers=headers).json()[0]["face_enrollment_status"] == "consented_pending"
    assert api.post(f"/api/students/{student_id}/face-consent", headers=headers, json={"consent_given": False}).status_code == 201
    assert api.get(f"/api/students/{student_id}", headers=headers).json()["face_enrollment_status"] == "consent_declined"
    dashboard = api.get("/api/admin/dashboard", headers=headers)
    assert dashboard.status_code == 200
    assert dashboard.json()["total_faculty"] == 1
    assert dashboard.json()["total_hods"] == 1
    assert dashboard.json()["total_students"] == 1
