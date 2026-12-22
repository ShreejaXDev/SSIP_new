import uuid
from datetime import datetime, time, timedelta, timezone

import numpy as np

from app import models
from app.core.config import settings
from app.services import face_recognition as face
from app.services.lecture_workflow import now_local
from test_testing_sessions import _auth_header, _blank_jpeg_data_url, _seed_academic_setup


def test_gallery_requires_current_consent_active_enrollment_and_division(client):
    _, factory = client
    with factory() as db:
        seed = _seed_academic_setup(db)
        student = seed["student"]
        division_id = student.division_id
        assert student.id in face.load_division_gallery(db, division_id)[0]
        assert face.load_division_gallery(db, uuid.uuid4())[0] == {}
        consent = db.query(models.StudentFaceConsent).filter_by(student_id=student.id).one()
        db.delete(consent)
        db.flush()
        assert face.load_division_gallery(db, division_id)[0] == {}
        db.add(models.StudentFaceConsent(student_id=student.id, recorded_by_user_id=seed["admin"].id, consent_given=True))
        db.flush()
        student.is_active = False
        db.flush()
        assert face.load_division_gallery(db, division_id)[0] == {}
        student.is_active = True
        db.flush()
        assert student.id in face.load_division_gallery(db, division_id)[0]
        db.add(models.StudentFaceConsent(student_id=student.id, recorded_by_user_id=seed["admin"].id,
                                         consent_given=False, recorded_at=datetime.now(timezone.utc) + timedelta(seconds=1)))
        db.flush()
        assert face.load_division_gallery(db, division_id)[0] == {}


def test_scheduled_recognition_requires_two_frames_and_preserves_manual_override(client, monkeypatch):
    api, factory = client
    monkeypatch.setattr(settings, "session_policy_mode", "testing")
    with factory() as db:
        seed = _seed_academic_setup(db)
        entry = seed["entry"]
        entry.day_of_week = now_local().weekday()
        entry.starts_at, entry.ends_at = time(0), time(23, 59, 59)
        entry_id, student_id = str(entry.id), str(seed["student"].id)
        vec = seed["student_vec"]
        db.commit()
    headers = _auth_header(api, "faculty1.test@vargdarpan.edu", "Pass1234!", "faculty")
    started = api.post("/api/faculty/lectures", headers=headers, json={"timetable_entry_id": entry_id, "mode": "scheduled"})
    assert started.status_code == 201, started.text
    session_id = started.json()["id"]
    validation = face.FaceValidationResult(True, 1, True, "ready", "Ready", 1.0)
    monkeypatch.setattr(face.FaceEngine, "extract_all_faces_from_classroom", lambda self, frame: [(validation, vec)])
    url = f"/api/faculty/lectures/{session_id}/recognize-attendance"
    frame = _blank_jpeg_data_url()
    single = api.post(url, headers=headers, json={"frames": [frame], "min_confirmations": 1})
    assert single.status_code == 200, single.text
    assert single.json()["confirmed_students"] == []
    double = api.post(url, headers=headers, json={"frames": [frame, frame]})
    assert double.status_code == 200, double.text
    assert len(double.json()["newly_marked_student_ids"]) == 1
    repeat = api.post(url, headers=headers, json={"frames": [frame, frame]})
    assert repeat.json()["newly_marked_student_ids"] == []
    assert api.put(f"/api/faculty/lectures/{session_id}/attendance/{student_id}", headers=headers,
                   json={"status": "absent"}).status_code == 200
    assert api.post(url, headers=headers, json={"frames": [frame, frame]}).json()["newly_marked_student_ids"] == []
    with factory() as db:
        records = db.query(models.AttendanceRecord).filter_by(lecture_session_id=uuid.UUID(session_id)).all()
        assert len(records) == 1 and records[0].source == "manual"
