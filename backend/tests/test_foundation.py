from datetime import date, time, timedelta, timezone
import uuid

from app.models import (AcademicYear, AuditLog, Department, Division, Faculty, EngagementObservation,
                        FacultySubjectAssignment, HOD, LectureSession, LectureStatus,
                        Role, Semester, Student, Subject, TimetableEntry, User)
from app.core.config import Settings
from pydantic import ValidationError
from app.security import hash_password
from app.services.lecture_workflow import now_local


def auth(client, email, password):
    role = "hod" if email.startswith("hod") else "faculty" if "faculty" in email or "lecturer" in email else "admin"
    result = client.post("/api/auth/login", json={"email": email, "password": password, "role": role})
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


def test_hod_department_dashboard_records_and_timetable_management(client):
    api, factory = client
    with factory() as db:
        own = Department(code="CSE", name="Computer Science")
        other = Department(code="ECE", name="Electronics")
        year = AcademicYear(label="2026-27", starts_on=date(2026, 6, 1), ends_on=date(2027, 5, 31), is_current=True)
        semester = Semester(number=5, name="Semester 5")
        hod_user = User(email="hod-scope@example.com", password_hash=hash_password("hod-password"), full_name="CSE HOD", role=Role.HOD)
        faculty_user = User(email="department-faculty@example.com", password_hash=hash_password("faculty-password"), full_name="CSE Faculty", role=Role.FACULTY)
        other_faculty_user = User(email="other-faculty@example.com", password_hash=hash_password("other-password"), full_name="ECE Faculty", role=Role.FACULTY)
        db.add_all([own, other, year, semester, hod_user, faculty_user, other_faculty_user]); db.flush()
        hod = HOD(user_id=hod_user.id, department_id=own.id, employee_id="HOD-CSE")
        own_division = Division(department_id=own.id, academic_year_id=year.id, semester_id=semester.id, name="CSE-A")
        other_division = Division(department_id=other.id, academic_year_id=year.id, semester_id=semester.id, name="ECE-A")
        faculty = Faculty(user_id=faculty_user.id, department_id=own.id, employee_id="FAC-CSE")
        other_faculty = Faculty(user_id=other_faculty_user.id, department_id=other.id, employee_id="FAC-ECE")
        own_subject = Subject(department_id=own.id, code="CSE501", name="Networks")
        other_subject = Subject(department_id=other.id, code="ECE501", name="Signals")
        db.add_all([hod, own_division, other_division, faculty, other_faculty, own_subject, other_subject]); db.flush()
        student = Student(full_name="CSE Student", enrollment_number="CSE-01", roll_number="1", division_id=own_division.id)
        other_student = Student(full_name="ECE Student", enrollment_number="ECE-01", roll_number="1", division_id=other_division.id)
        db.add_all([student, other_student])
        db.add(FacultySubjectAssignment(faculty_id=faculty.id, subject_id=own_subject.id, division_id=own_division.id, academic_year_id=year.id))
        db.add(FacultySubjectAssignment(faculty_id=other_faculty.id, subject_id=other_subject.id, division_id=other_division.id, academic_year_id=year.id))
        db.commit()
        ids = tuple(str(value.id) for value in (own_division, other_division, faculty, other_faculty, own_subject, other_subject, student, other_student, year))
    own_division_id, other_division_id, faculty_id, other_faculty_id, subject_id, other_subject_id, student_id, other_student_id, year_id = ids
    headers = auth(api, "hod-scope@example.com", "hod-password")
    dashboard = api.get("/api/hod/dashboard", headers=headers)
    assert dashboard.status_code == 200 and dashboard.json()["students"] == 1
    hod_students = api.get("/api/students", headers=headers).json()
    assert [row["id"] for row in hod_students] == [student_id]
    assert "face_enrollment_status" not in hod_students[0]
    assert api.get(f"/api/students/{other_student_id}", headers=headers).status_code == 404
    assert [row["id"] for row in api.get("/api/hod/faculty", headers=headers).json()] == [faculty_id]
    assert all(row["division_id"] == own_division_id for row in api.get("/api/timetable", headers=headers).json())
    now = now_local()
    start = (now - timedelta(minutes=10)).time().replace(second=0, microsecond=0)
    end = (now + timedelta(minutes=40)).time().replace(second=0, microsecond=0)
    slot = {"faculty_id": faculty_id, "subject_id": subject_id, "division_id": own_division_id, "academic_year_id": year_id, "day_of_week": now.weekday(), "starts_at": start.isoformat(), "ends_at": end.isoformat()}
    created = api.post("/api/timetable", headers=headers, json=slot)
    assert created.status_code == 201, created.text
    outside = {**slot, "faculty_id": other_faculty_id, "subject_id": other_subject_id, "division_id": other_division_id}
    assert api.post("/api/timetable", headers=headers, json=outside).status_code == 403
    assert api.get("/api/hod/dashboard", headers=auth(api, "department-faculty@example.com", "faculty-password")).status_code == 403
    lecture = api.post("/api/faculty/lectures", headers=headers, json={"timetable_entry_id": created.json()["id"], "scheduled_date": now.date().isoformat(), "topic": "Department review"})
    assert lecture.status_code == 201, lecture.text
    assert api.get(f"/api/faculty/lectures/{lecture.json()['id']}", headers=headers).status_code == 200
    with factory() as db:
        foreign_session = LectureSession(timetable_entry_id=None, faculty_id=uuid.UUID(other_faculty_id), subject_id=uuid.UUID(other_subject_id), division_id=uuid.UUID(other_division_id), scheduled_at=now, started_at=now, status=LectureStatus.ATTENDANCE_COLLECTION)
        db.add(foreign_session); db.commit(); foreign_session_id = str(foreign_session.id)
    assert api.get(f"/api/faculty/lectures/{foreign_session_id}", headers=headers).status_code == 404


def test_invalid_login_is_rejected(client):
    api, _ = client
    response = api.post("/api/auth/login", json={"email": "nobody@example.com", "password": "wrong", "role": "admin"})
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
    assert api.post("/api/auth/login", json={"email": "admin-profile@example.com", "password": "starting-password", "role": "admin"}).status_code == 401
    assert api.post("/api/auth/login", json={"email": "admin-profile@example.com", "password": "replacement-password", "role": "admin"}).status_code == 200
    assert api.post("/api/auth/login", json={"email": "admin-profile@example.com", "password": "replacement-password", "role": "faculty"}).status_code == 401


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
    assert api.post("/api/auth/login", json={"email": "new@example.com", "password": "long-secure-password", "role": "faculty"}).status_code == 401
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


def test_faculty_live_lecture_attendance_and_report_workflow(client):
    api, factory = client
    today = now_local().date()
    with factory() as db:
        department = Department(code="CSE", name="Computer Science")
        year = AcademicYear(label="2028-29", starts_on=date(2028, 6, 1), ends_on=date(2029, 5, 31), is_current=True)
        semester = Semester(number=8, name="Semester 8")
        user = User(email="lecturer@example.com", password_hash=hash_password("lecturer-password"), full_name="Lecturer One", role=Role.FACULTY)
        other_user = User(email="other-lecturer@example.com", password_hash=hash_password("other-lecturer-password"), full_name="Lecturer Two", role=Role.FACULTY)
        db.add_all([department, year, semester, user, other_user])
        db.flush()
        division = Division(department_id=department.id, academic_year_id=year.id, semester_id=semester.id, name="A")
        other_division = Division(department_id=department.id, academic_year_id=year.id, semester_id=semester.id, name="B")
        faculty = Faculty(user_id=user.id, department_id=department.id, employee_id="FC-1")
        other_faculty = Faculty(user_id=other_user.id, department_id=department.id, employee_id="FC-2")
        subject = Subject(department_id=department.id, code="CS801", name="Systems")
        db.add_all([division, other_division, faculty, other_faculty, subject])
        db.flush()
        student1 = Student(division_id=division.id, full_name="Student One", enrollment_number="E-801", roll_number="1")
        student2 = Student(division_id=division.id, full_name="Student Two", enrollment_number="E-802", roll_number="2")
        other_student = Student(division_id=other_division.id, full_name="Student Other", enrollment_number="E-803", roll_number="1")
        db.add_all([student1, student2, other_student])
        db.add(FacultySubjectAssignment(faculty_id=faculty.id, subject_id=subject.id, division_id=division.id, academic_year_id=year.id))
        db.flush()
        entry = TimetableEntry(faculty_id=faculty.id, subject_id=subject.id, division_id=division.id, academic_year_id=year.id, day_of_week=today.weekday(), starts_at=time(0, 0), ends_at=time(23, 59), active=True)
        db.add(entry)
        db.commit()
        entry_id, student1_id, student2_id, outside_student_id = map(str, (entry.id, student1.id, student2.id, other_student.id))

    faculty_headers = auth(api, "lecturer@example.com", "lecturer-password")
    other_headers = auth(api, "other-lecturer@example.com", "other-lecturer-password")
    timetable = api.get("/api/faculty/timetable", headers=faculty_headers)
    assert timetable.status_code == 200 and timetable.json()[0]["subject_name"] == "Systems"
    started = api.post("/api/faculty/lectures", headers=faculty_headers, json={"timetable_entry_id": entry_id, "scheduled_date": today.isoformat(), "topic": "Networking"})
    assert started.status_code == 201, started.text
    session_id = started.json()["id"]
    active = api.get(f"/api/faculty/lectures/{session_id}", headers=faculty_headers).json()
    assert active["session"]["status"] == "attendance_collection"
    assert len(active["attendance"]["students"]) == 2
    assert api.get(f"/api/faculty/lectures/{session_id}", headers=other_headers).status_code == 404
    assert api.put(f"/api/faculty/lectures/{session_id}/attendance/{outside_student_id}", headers=faculty_headers, json={"status": "present"}).status_code == 404
    assert api.put(f"/api/faculty/lectures/{session_id}/attendance/{student1_id}", headers=faculty_headers, json={"status": "present"}).status_code == 200
    assert api.post(f"/api/faculty/lectures/{session_id}/finalize-attendance", headers=faculty_headers).status_code == 409
    with factory() as db:
        session = db.get(LectureSession, uuid.UUID(session_id))
        session.started_at = now_local().astimezone(timezone.utc) - timedelta(minutes=6)
        db.commit()
    finalized = api.post(f"/api/faculty/lectures/{session_id}/finalize-attendance", headers=faculty_headers)
    assert finalized.status_code == 200, finalized.text
    assert (finalized.json()["total_enrolled"], finalized.json()["total_present"], finalized.json()["total_absent"]) == (2, 1, 1)
    corrected = api.put(f"/api/faculty/lectures/{session_id}/attendance/{student2_id}", headers=faculty_headers, json={"status": "present"})
    assert corrected.status_code == 200 and corrected.json()["total_present"] == 2, corrected.text
    assert api.post(f"/api/faculty/lectures/{session_id}/start-engagement", headers=faculty_headers).status_code == 200
    observation_payload = {"observations": [
        {"observed_at": (now_local() - timedelta(minutes=1)).isoformat(), "student_id": student1_id,
         "score": 0.8, "category": "high", "confidence": 0.9, "quality": 0.85,
         "indicators": {"head_orientation": "forward"}, "tracker_id": "track-1"},
        {"observed_at": now_local().isoformat(), "student_id": student1_id,
         "score": 0.7, "category": "high", "confidence": 0.88, "quality": 0.82,
         "indicators": {"head_orientation": "forward"}, "tracker_id": "track-1"},
    ]}
    ingested = api.post(f"/api/faculty/lectures/{session_id}/vision-observations", headers=faculty_headers, json=observation_payload)
    assert ingested.status_code == 200 and ingested.json()["accepted"] == 2, ingested.text
    with factory() as db:
        assert db.query(EngagementObservation).filter_by(lecture_session_id=uuid.UUID(session_id)).count() == 2
    ended = api.post(f"/api/faculty/lectures/{session_id}/end", headers=faculty_headers)
    assert ended.status_code == 200
    assert ended.json()["session"]["status"] == "report_generated"
    assert ended.json()["report"]["average_classroom_engagement"] == 0.75
    assert ended.json()["report"]["engagement_distribution"]["high"] == 1
    assert ended.json()["report"]["engagement_distribution"]["insufficient_evidence"] == 1
    history = api.get("/api/faculty/history", headers=faculty_headers)
    assert history.status_code == 200 and len(history.json()) == 1
    detail = api.get(f"/api/faculty/lectures/{session_id}/students/{student1_id}/engagement", headers=faculty_headers)
    assert detail.status_code == 200
    assert detail.json()["engagement_category"] == "high"
    assert len(detail.json()["observations"]) == 2
