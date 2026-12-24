"""Integration tests for anonymous MobileNetV2 engagement workflow."""
import base64
from datetime import date, datetime, time, timedelta, timezone

import cv2
import numpy as np

from app import models
from app.core.config import settings
from app.security import hash_password
from app.services import engagement_inference, lecture_workflow


def _blank_jpeg_data_url() -> str:
    img = np.full((240, 320, 3), 180, dtype=np.uint8)
    ok, buf = cv2.imencode(".jpg", img)
    assert ok
    return "data:image/jpeg;base64," + base64.b64encode(buf.tobytes()).decode("ascii")


def _auth_header(client, email: str, password: str, role: str) -> dict[str, str]:
    res = client.post("/api/auth/login", json={"email": email, "password": password, "role": role})
    assert res.status_code == 200, res.text
    return {"Authorization": f"Bearer {res.json()['access_token']}"}


def _seed_setup(db):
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
    subject = models.Subject(name="Mobile Computing", code="MCC", department_id=dept.id)
    db.add(subject)
    db.flush()
    faculty_user = models.User(
        full_name="Faculty One",
        email="faculty1@vargdarpan.edu",
        password_hash=hash_password("Pass1234!"),
        role="faculty",
        is_active=True,
    )
    other_user = models.User(
        full_name="Admin User",
        email="admin1@vargdarpan.edu",
        password_hash=hash_password("Pass1234!"),
        role="admin",
        is_active=True,
    )
    db.add_all([faculty_user, other_user])
    db.flush()
    faculty = models.Faculty(
        user_id=faculty_user.id,
        department_id=dept.id,
        employee_id="EMP01",
        abbreviation="F1",
    )
    db.add(faculty)
    db.flush()
    student = models.Student(
        division_id=division.id,
        enrollment_number="23CE001",
        roll_number="1",
        full_name="Student One",
        is_active=True,
    )
    db.add(student)
    db.flush()
    now_local = lecture_workflow.now_local()
    entry = models.TimetableEntry(
        academic_year_id=year.id,
        division_id=division.id,
        subject_id=subject.id,
        faculty_id=faculty.id,
        day_of_week=now_local.weekday(),
        starts_at=time(0, 1),
        ends_at=time(23, 58),
        room="Lab 1",
        lecture_type="lecture",
        active=True,
    )
    db.add(entry)
    db.commit()
    return entry


def test_testing_mode_anonymous_engagement_and_auth_isolation(client, monkeypatch):
    test_client, SessionLocal = client
    with SessionLocal() as db:
        entry = _seed_setup(db)

    faculty_headers = _auth_header(test_client, "faculty1@vargdarpan.edu", "Pass1234!", "faculty")
    admin_headers = _auth_header(test_client, "admin1@vargdarpan.edu", "Pass1234!", "admin")

    # Unauthorized role cannot access engagement status
    assert test_client.get("/api/faculty/engagement-status", headers=admin_headers).status_code == 403
    assert test_client.get("/api/faculty/engagement-status").status_code == 401

    monkeypatch.setattr(
        lecture_workflow,
        "analyze_classroom_engagement_frame",
        lambda image_b64, max_people=None, skip_face_signals=False: {
            "model_version": "mobilenetv2-classroom-engagement-v1",
            "device": "cpu",
            "people_detected": 3,
            "valid_crops": 2,
            "rejected_crops": 1,
            "counts": {"oriented": 2, "diverted": 0, "obscured": 0},
            "mean_probabilities": {"oriented": 0.85, "diverted": 0.1, "obscured": 0.05},
            "mean_confidence": 0.85,
            "evidence_status": "valid",
            "detection_ms": 22.5,
            "inference_ms": 12.1,
            "total_ms": 36.4,
            "fps": 27.4,
            "error": None,
        },
    )

    start_res = test_client.post(
        "/api/faculty/lectures",
        headers=faculty_headers,
        json={"timetable_entry_id": str(entry.id), "mode": "testing"},
    )
    assert start_res.status_code == 201, start_res.text
    session_id = start_res.json()["id"]

    # Unauthorized user cannot post frames
    assert (
        test_client.post(
            f"/api/faculty/lectures/{session_id}/analyze-engagement",
            headers=admin_headers,
            json={"image": _blank_jpeg_data_url()},
        ).status_code
        == 404
    )

    frame_res = test_client.post(
        f"/api/faculty/lectures/{session_id}/analyze-frame",
        headers=faculty_headers,
        json={"image": _blank_jpeg_data_url()},
    )
    assert frame_res.status_code == 200, frame_res.text
    payload = frame_res.json()
    assert payload["latest_classroom_engagement"]["valid_crops"] == 2
    assert payload["classroom_engagement"]["total_observations"] == 1
    assert payload["classroom_engagement"]["counts"]["oriented"] == 2

    # Anonymous observation stored with student_id=None, and zero official attendance records created
    with SessionLocal() as db:
        all_obs = db.query(models.EngagementObservation).all()
        assert len(all_obs) == 1
        assert all_obs[0].student_id is None
        assert db.query(models.AttendanceRecord).count() == 0

    stop_res = test_client.post(f"/api/faculty/lectures/{session_id}/stop-testing", headers=faculty_headers)
    assert stop_res.status_code == 200


def test_scheduled_session_engagement_and_15_30_45_60_windows(client, monkeypatch):
    test_client, SessionLocal = client
    with SessionLocal() as db:
        entry = _seed_setup(db)

    faculty_headers = _auth_header(test_client, "faculty1@vargdarpan.edu", "Pass1234!", "faculty")
    start_res = test_client.post(
        "/api/faculty/lectures",
        headers=faculty_headers,
        json={"timetable_entry_id": str(entry.id), "mode": "scheduled"},
    )
    assert start_res.status_code == 201, start_res.text
    session_id = start_res.json()["id"]

    # Backdate started_at by 35 minutes so attendance window can be finalized and 15m/30m intervals are completed
    with SessionLocal() as db:
        sess = db.get(models.LectureSession, start_res.json()["id"] if False else __import__("uuid").UUID(session_id))
        sess.started_at = datetime.now(timezone.utc) - timedelta(minutes=35)
        db.commit()

    assert test_client.post(f"/api/faculty/lectures/{session_id}/finalize-attendance", headers=faculty_headers).status_code == 200
    assert test_client.post(f"/api/faculty/lectures/{session_id}/start-engagement", headers=faculty_headers).status_code == 200

    monkeypatch.setattr(
        lecture_workflow,
        "analyze_classroom_engagement_frame",
        lambda image_b64, max_people=None, skip_face_signals=False: {
            "model_version": "mobilenetv2-classroom-engagement-v1",
            "device": "cpu",
            "people_detected": 4,
            "valid_crops": 3,
            "rejected_crops": 1,
            "counts": {"oriented": 2, "diverted": 1, "obscured": 0},
            "mean_probabilities": {"oriented": 0.65, "diverted": 0.25, "obscured": 0.1},
            "mean_confidence": 0.72,
            "evidence_status": "valid",
            "detection_ms": 20.0,
            "inference_ms": 10.0,
            "total_ms": 31.0,
            "fps": 32.2,
            "error": None,
        },
    )

    eng_res = test_client.post(
        f"/api/faculty/lectures/{session_id}/analyze-engagement",
        headers=faculty_headers,
        json={"image": _blank_jpeg_data_url()},
    )
    assert eng_res.status_code == 200, eng_res.text
    assert eng_res.json()["classroom_engagement"]["total_observations"] == 1

    # Simulate ML service error: must not crash and must not store fake observation
    monkeypatch.setattr(
        lecture_workflow,
        "analyze_classroom_engagement_frame",
        lambda image_b64, max_people=None, skip_face_signals=False: engagement_inference._error_result("Service down"),
    )
    err_res = test_client.post(
        f"/api/faculty/lectures/{session_id}/analyze-engagement",
        headers=faculty_headers,
        json={"image": _blank_jpeg_data_url()},
    )
    assert err_res.status_code == 200
    assert err_res.json()["latest_classroom_engagement"]["evidence_status"] == "error"
    assert err_res.json()["classroom_engagement"]["total_observations"] == 1

    end_res = test_client.post(f"/api/faculty/lectures/{session_id}/end", headers=faculty_headers)
    assert end_res.status_code == 200, end_res.text
    report = end_res.json()["report"]
    ce = report["classroom_engagement"]
    assert ce["total_observations"] == 1
    assert ce["counts"] == {"oriented": 2, "diverted": 1, "obscured": 0}
    assert ce["orientation_index"] == 66.7
    assert ce["diverted_percentage"] == 33.3
    assert ce["obscured_percentage"] == 0.0
    assert ce["evidence_coverage_percentage"] == 75.0
    windows = {w["interval_minutes"]: w for w in ce["time_windows"]}
    # 35-minute lecture: 15m and 30m completed; 45m and 60m must NOT be fabricated
    assert windows[15]["completed"] is True
    assert windows[30]["completed"] is True
    assert windows[45]["completed"] is False
    assert windows[45]["status"] == "interval_not_reached"
    assert windows[45]["oriented_proportion"] is None
    assert windows[60]["completed"] is False


def test_all_crops_rejected_returns_insufficient_evidence_not_zero(client, monkeypatch):
    test_client, SessionLocal = client
    with SessionLocal() as db:
        entry = _seed_setup(db)

    faculty_headers = _auth_header(test_client, "faculty1@vargdarpan.edu", "Pass1234!", "faculty")
    start_res = test_client.post(
        "/api/faculty/lectures",
        headers=faculty_headers,
        json={"timetable_entry_id": str(entry.id), "mode": "testing"},
    )
    session_id = start_res.json()["id"]

    monkeypatch.setattr(
        lecture_workflow,
        "analyze_classroom_engagement_frame",
        lambda image_b64, max_people=None, skip_face_signals=False: {
            "model_version": "mobilenetv2-classroom-engagement-v1",
            "device": "cpu",
            "people_detected": 2,
            "valid_crops": 0,
            "rejected_crops": 2,
            "counts": {"oriented": 0, "diverted": 0, "obscured": 0},
            "mean_probabilities": None,
            "mean_confidence": None,
            "evidence_status": "insufficient_evidence",
            "body_indicators": {},
            "face_indicators": {"faces_detected": 0, "face_visible_count": 0, "face_confidence_mean": None, "head_orientation": "unavailable", "gaze_direction": "not_implemented"},
            "detection_ms": 15.0,
            "inference_ms": 0.0,
            "total_ms": 16.0,
            "fps": 62.5,
            "error": None,
        },
    )
    res = test_client.post(
        f"/api/faculty/lectures/{session_id}/analyze-frame",
        headers=faculty_headers,
        json={"image": _blank_jpeg_data_url()},
    )
    assert res.status_code == 200
    ce = res.json()["classroom_engagement"]
    assert ce["status"] == "insufficient_evidence"
    assert ce["orientation_index"] is None
    assert ce["face_indicators"]["gaze_direction"] == "not_implemented"
