import base64
from datetime import date, datetime, time, timezone

import cv2
import numpy as np

from app import models
from app.core.config import settings
from app.security import hash_password
from app.services import face_recognition


def _blank_jpeg_data_url() -> str:
    img = np.full((240, 320, 3), 180, dtype=np.uint8)
    ok, buf = cv2.imencode(".jpg", img)
    assert ok
    return "data:image/jpeg;base64," + base64.b64encode(buf.tobytes()).decode("ascii")


def _auth_header(client, email: str, password: str, role: str) -> dict[str, str]:
    res = client.post("/api/auth/login", json={"email": email, "password": password, "role": role})
    assert res.status_code == 200, res.text
    return {"Authorization": f"Bearer {res.json()['access_token']}"}


def _seed_academic_setup(db):
    dept = models.Department(name="Computer Engineering", code="CE", is_active=True)
    db.add(dept)
    db.flush()

    year = models.AcademicYear(
        label="2026-27",
        starts_on=date(2026, 6, 1),
        ends_on=date(2027, 5, 31),
        is_current=True,
    )
    db.add(year)
    db.flush()

    sem = models.Semester(number=6, name="Semester 6")
    db.add(sem)
    db.flush()

    division = models.Division(
        name="6CE1",
        department_id=dept.id,
        academic_year_id=year.id,
        semester_id=sem.id,
    )
    db.add(division)
    db.flush()

    batch = models.Batch(name="A1", division_id=division.id)
    db.add(batch)
    db.flush()

    subject = models.Subject(name="Mobile Computing", code="MCC", department_id=dept.id)
    db.add(subject)
    db.flush()

    admin = models.User(
        full_name="Admin User",
        email="admin.test@vargdarpan.edu",
        password_hash=hash_password("Pass1234!"),
        role="admin",
        is_active=True,
    )
    hod = models.User(
        full_name="HOD User",
        email="hod.test@vargdarpan.edu",
        password_hash=hash_password("Pass1234!"),
        role="hod",
        is_active=True,
    )
    faculty1 = models.User(
        full_name="Prof. One",
        email="faculty1.test@vargdarpan.edu",
        password_hash=hash_password("Pass1234!"),
        role="faculty",
        is_active=True,
    )
    faculty2 = models.User(
        full_name="Prof. Two",
        email="faculty2.test@vargdarpan.edu",
        password_hash=hash_password("Pass1234!"),
        role="faculty",
        is_active=True,
    )
    db.add_all([admin, hod, faculty1, faculty2])
    db.flush()

    db.add(models.HOD(user_id=hod.id, department_id=dept.id, employee_id="HOD001"))
    fac1 = models.Faculty(user_id=faculty1.id, department_id=dept.id, employee_id="FAC001", abbreviation="P1")
    fac2 = models.Faculty(user_id=faculty2.id, department_id=dept.id, employee_id="FAC002", abbreviation="P2")
    db.add_all([fac1, fac2])
    db.flush()

    # Put timetable slot on a DIFFERENT weekday so it is always out-of-schedule today
    other_weekday = (datetime.now().weekday() + 3) % 7
    entry = models.TimetableEntry(
        academic_year_id=year.id,
        division_id=division.id,
        subject_id=subject.id,
        faculty_id=fac1.id,
        day_of_week=other_weekday,
        starts_at=time(10, 10),
        ends_at=time(11, 10),
        room="A-101",
        lecture_type="Theory",
        batch="A1",
        active=True,
    )
    db.add(entry)
    db.flush()

    student_vec = np.zeros(128, dtype=np.float32)
    student_vec[0] = 1.0
    student = models.Student(
        full_name="Aarav Mehta",
        enrollment_number="23CE001",
        roll_number="1",
        email="aarav@vargdarpan.edu",
        division_id=division.id,
        batch_id=batch.id,
        face_enrollment_status="enrolled",
        is_active=True,
    )
    db.add(student)
    db.flush()

    now = datetime.now(timezone.utc)
    db.add(
        models.StudentFaceConsent(
            student_id=student.id,
            recorded_by_user_id=admin.id,
            consent_given=True,
            recorded_at=now,
        )
    )
    emb = models.StudentFaceEmbedding(
        student_id=student.id,
        encrypted_embedding=face_recognition.seal_embedding(student.id, student_vec),
        model_version="sface-unit-test",
        consent_recorded_at=now,
        active=True,
        sample_count=1,
        enrolled_by_user_id=admin.id,
    )
    db.add(emb)
    db.commit()

    return {
        "entry": entry,
        "faculty1": faculty1,
        "faculty2": faculty2,
        "hod": hod,
        "admin": admin,
        "student": student,
        "student_vec": student_vec,
    }


def test_testing_session_anytime_recognition_and_strict_isolation(client, monkeypatch):
    test_client, TestingSession = client
    monkeypatch.setattr(settings, "session_policy_mode", "testing")

    with TestingSession() as db:
        seeded = _seed_academic_setup(db)

    f1_headers = _auth_header(test_client, "faculty1.test@vargdarpan.edu", "Pass1234!", "faculty")
    f2_headers = _auth_header(test_client, "faculty2.test@vargdarpan.edu", "Pass1234!", "faculty")
    hod_headers = _auth_header(test_client, "hod.test@vargdarpan.edu", "Pass1234!", "hod")
    admin_headers = _auth_header(test_client, "admin.test@vargdarpan.edu", "Pass1234!", "admin")

    # 1. Policy reports testing mode enabled
    policy_res = test_client.get("/api/faculty/session-policy", headers=f1_headers)
    assert policy_res.status_code == 200
    assert policy_res.json()["testing_mode"] is True
    assert policy_res.json()["allow_anytime_start"] is True

    # 2. Other faculty cannot start someone else's timetable entry
    forbidden_res = test_client.post(
        "/api/faculty/lectures",
        json={"timetable_entry_id": str(seeded["entry"].id)},
        headers=f2_headers,
    )
    assert forbidden_res.status_code == 404

    # 3. Assigned faculty starts Testing Session outside scheduled day/time
    start_res = test_client.post(
        "/api/faculty/lectures",
        json={"timetable_entry_id": str(seeded["entry"].id), "topic": "Camera Recognition Check"},
        headers=f1_headers,
    )
    assert start_res.status_code == 201, start_res.text
    started = start_res.json()
    assert started["session_type"] == "testing"
    assert started["status"] == "engagement_monitoring"
    session_id = started["id"]

    # 4. Duplicate active testing session for same lecture is prevented
    dup_res = test_client.post(
        "/api/faculty/lectures",
        json={"timetable_entry_id": str(seeded["entry"].id)},
        headers=f1_headers,
    )
    assert dup_res.status_code == 409

    # 5. Official attendance/report endpoints are blocked on testing sessions
    assert (
        test_client.post(f"/api/faculty/lectures/{session_id}/finalize-attendance", headers=f1_headers).status_code
        == 409
    )
    assert (
        test_client.post(f"/api/faculty/lectures/{session_id}/start-engagement", headers=f1_headers).status_code == 409
    )
    assert (
        test_client.post(
            f"/api/faculty/lectures/{session_id}/recognize-attendance",
            json={"frames": [_blank_jpeg_data_url()], "min_confirmations": 1},
            headers=f1_headers,
        ).status_code
        == 409
    )

    # 6. Blank frame runs real detector and cleanly sees 0 faces
    blank_res = test_client.post(
        f"/api/faculty/lectures/{session_id}/analyze-frame",
        json={"image": _blank_jpeg_data_url()},
        headers=f1_headers,
    )
    assert blank_res.status_code == 200, blank_res.text
    assert blank_res.json()["faces_detected"] == 0
    assert blank_res.json()["engagement"]["category"] == "insufficient_evidence"
    assert blank_res.json()["engagement"]["confidence"] is None

    # 7. Frame with 1 enrolled face + 1 unknown face identifies student and flags unknown honestly
    unknown_vec = np.zeros(128, dtype=np.float32)
    unknown_vec[0] = -1.0
    monkeypatch.setattr(
        face_recognition.default_engine,
        "extract_all_faces_from_classroom",
        lambda _bgr: [
            (
                face_recognition.FaceValidationResult(
                    face_detected=True,
                    face_count=2,
                    quality_ok=True,
                    status_code="ready",
                    message="Face ready",
                    quality_score=0.95,
                    bbox=(20, 20, 80, 80),
                ),
                seeded["student_vec"],
            ),
            (
                face_recognition.FaceValidationResult(
                    face_detected=True,
                    face_count=2,
                    quality_ok=True,
                    status_code="ready",
                    message="Face ready",
                    quality_score=0.92,
                    bbox=(140, 20, 80, 80),
                ),
                unknown_vec,
            ),
        ],
    )

    frame_1 = test_client.post(
        f"/api/faculty/lectures/{session_id}/analyze-frame",
        json={"image": _blank_jpeg_data_url()},
        headers=f1_headers,
    )
    assert frame_1.status_code == 200, frame_1.text
    body1 = frame_1.json()
    assert body1["faces_detected"] == 2
    assert body1["detections"][0]["status"] == "matched"
    assert body1["detections"][0]["student"]["enrollment_number"] == "23CE001"
    assert body1["detections"][0]["student"]["division_name"] == "6CE1"
    assert body1["detections"][1]["status"] == "unknown"
    assert body1["detections"][1]["student"] is None
    assert body1["engagement"]["category"] == "insufficient_evidence"
    assert body1["engagement"]["confidence"] is None

    # Second scan deduplicates same student instead of adding duplicate student entry
    frame_2 = test_client.post(
        f"/api/faculty/lectures/{session_id}/analyze-frame",
        json={"image": _blank_jpeg_data_url()},
        headers=f1_headers,
    )
    assert frame_2.status_code == 200
    summary2 = frame_2.json()["testing_summary"]
    assert summary2["recognized_students_count"] == 1
    assert summary2["recognized_students"][0]["detections"] == 2
    assert summary2["unknown_faces_count"] == 2

    # 8. Stop Testing Session saves results cleanly and creates NO official report
    stop_res = test_client.post(f"/api/faculty/lectures/{session_id}/stop-testing", headers=f1_headers)
    assert stop_res.status_code == 200, stop_res.text
    stopped = stop_res.json()
    assert stopped["report"] is None
    assert stopped["session"]["status"] == "completed"
    assert stopped["session"]["ended_at"] is not None

    # 9. Testing history lists the session & detail endpoint returns summary, while official history stays empty
    list_res = test_client.get("/api/faculty/testing-sessions", headers=f1_headers)
    assert list_res.status_code == 200
    assert len(list_res.json()) == 1
    assert list_res.json()[0]["id"] == session_id
    assert list_res.json()[0]["recognized_students_count"] == 1

    detail_res = test_client.get(f"/api/faculty/testing-sessions/{session_id}", headers=f1_headers)
    assert detail_res.status_code == 200
    assert detail_res.json()["testing_summary"]["unknown_faces_count"] == 2

    # Other faculty cannot inspect faculty1's testing session
    assert test_client.get(f"/api/faculty/testing-sessions/{session_id}", headers=f2_headers).status_code == 404

    # Official endpoints & dashboards remain untouched
    assert test_client.get("/api/faculty/history", headers=f1_headers).json() == []
    assert test_client.get("/api/faculty/reports", headers=f1_headers).json() == []
    assert test_client.get("/api/faculty/dashboard", headers=f1_headers).json()["total_lectures_conducted"] == 0
    hod_dash = test_client.get("/api/hod/dashboard", headers=hod_headers).json()
    assert hod_dash["lecture_sessions"] == 0
    assert hod_dash["recent_sessions"] == []
    assert test_client.get("/api/admin/dashboard", headers=admin_headers).json()["academic_summary"]["completed_lectures"] == 0

    # Starting a new testing session on the same lecture after stopping works, and /end also stops safely with no report
    restart_res = test_client.post(
        "/api/faculty/lectures",
        json={"timetable_entry_id": str(seeded["entry"].id), "topic": "Second Testing Run"},
        headers=f1_headers,
    )
    assert restart_res.status_code == 201
    second_id = restart_res.json()["id"]
    end_res = test_client.post(f"/api/faculty/lectures/{second_id}/end", headers=f1_headers)
    assert end_res.status_code == 200
    assert end_res.json()["report"] is None
    assert end_res.json()["session"]["status"] == "completed"

    with TestingSession() as db:
        assert db.query(models.AttendanceRecord).count() == 0
        assert db.query(models.LectureReport).count() == 0
        assert db.query(models.StudentEngagementSummary).count() == 0
        assert db.query(models.TestingRecognitionEvent).count() == 4


def test_production_policy_enforces_timetable_restrictions(client, monkeypatch):
    test_client, TestingSession = client
    monkeypatch.setattr(settings, "session_policy_mode", "production")

    with TestingSession() as db:
        seeded = _seed_academic_setup(db)

    f1_headers = _auth_header(test_client, "faculty1.test@vargdarpan.edu", "Pass1234!", "faculty")

    policy_res = test_client.get("/api/faculty/session-policy", headers=f1_headers)
    assert policy_res.status_code == 200
    assert policy_res.json()["testing_mode"] is False
    assert policy_res.json()["allow_anytime_start"] is False

    # Out-of-schedule start rejected in production mode
    blocked = test_client.post(
        "/api/faculty/lectures",
        json={"timetable_entry_id": str(seeded["entry"].id)},
        headers=f1_headers,
    )
    assert blocked.status_code == 409

    # Explicit mode="testing" rejected in production mode
    blocked_mode = test_client.post(
        "/api/faculty/lectures",
        json={"timetable_entry_id": str(seeded["entry"].id), "mode": "testing"},
        headers=f1_headers,
    )
    assert blocked_mode.status_code == 403
