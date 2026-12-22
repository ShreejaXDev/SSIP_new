from datetime import datetime, timedelta, timezone
from uuid import UUID

from app import models
from app.core.config import settings
from test_testing_sessions import _auth_header, _seed_academic_setup


def test_empty_slot_and_testing_report_evidence(client, monkeypatch):
    api, factory = client
    monkeypatch.setattr(settings, "session_policy_mode", "testing")
    with factory() as db:
        seed = _seed_academic_setup(db)
        entry_id = str(seed["entry"].id)
        student_id = seed["student"].id
    owner = _auth_header(api, "faculty1.test@vargdarpan.edu", "Pass1234!", "faculty")
    other = _auth_header(api, "faculty2.test@vargdarpan.edu", "Pass1234!", "faculty")
    empty = api.get(f"/api/faculty/timetable/{entry_id}/session?scheduled_date=2026-12-22", headers=owner)
    assert empty.status_code == 200 and empty.json()["session"] is None
    assert api.get(f"/api/faculty/timetable/{entry_id}/session", headers=other).status_code == 404
    started = api.post("/api/faculty/lectures", headers=owner,
                       json={"timetable_entry_id": entry_id, "mode": "testing"})
    assert started.status_code == 201
    sid = started.json()["id"]
    with factory() as db:
        now = datetime.now(timezone.utc)
        db.add_all([
            models.TestingRecognitionEvent(lecture_session_id=UUID(sid), student_id=student_id,
                observed_at=now, status="matched", engagement_category="moderate", engagement_confidence=.8),
            models.TestingRecognitionEvent(lecture_session_id=UUID(sid), observed_at=now + timedelta(minutes=6),
                status="unknown"),
        ])
        db.commit()
    assert api.get(f"/api/faculty/testing-sessions/{sid}", headers=other).status_code == 404
    response = api.get(f"/api/faculty/testing-sessions/{sid}", headers=owner)
    assert response.status_code == 200
    report = response.json()["testing_summary"]
    assert report["engagement_status"]["category"] == "insufficient_evidence"
    assert report["student_engagement"][str(student_id)]["category"] == "moderate"
    assert report["engagement_distribution"]["moderate"] == 1
    assert sum(row["matched"] for row in report["timeline"]) == 1
    assert sum(row["unknown"] for row in report["timeline"]) == 1
    with factory() as db:
        assert db.query(models.AttendanceRecord).count() == 0
        assert db.query(models.LectureReport).count() == 0
