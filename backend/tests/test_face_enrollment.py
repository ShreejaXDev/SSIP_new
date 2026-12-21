import base64
import uuid
from datetime import date, time, timedelta, timezone

import cv2
import numpy as np
import pytest

from app.models import (
    AcademicYear,
    AuditLog,
    Batch,
    Department,
    Division,
    Faculty,
    HOD,
    LectureSession,
    Role,
    Semester,
    Student,
    StudentFaceEmbedding,
    Subject,
    TimetableEntry,
    User,
)
from app.security import hash_password
from app.services import face_recognition as fr
from app.services.lecture_workflow import now_local


def _encode_png_b64(img: np.ndarray) -> str:
    ok, buf = cv2.imencode(".png", img)
    assert ok
    return "data:image/png;base64," + base64.b64encode(buf.tobytes()).decode("ascii")


def _textured_face_image(seed: int, brightness: int = 135, variant: int = 0) -> np.ndarray:
    rng = np.random.default_rng(seed)
    img = np.full((320, 320, 3), brightness, dtype=np.uint8)
    noise = rng.integers(-45, 46, size=(140, 140, 3), dtype=np.int16)
    patch = np.clip(brightness + noise, 10, 245).astype(np.uint8)
    img[90:230, 90:230] = patch
    if variant == 0:
        cv2.circle(img, (140, 145), 10, (40, 40, 40), -1)
        cv2.circle(img, (180, 145), 10, (40, 40, 40), -1)
        cv2.ellipse(img, (160, 190), (22, 10), 0, 0, 180, (55, 35, 35), 2)
    else:
        # Structurally distinct pattern whose real SFace embedding is well below match threshold
        grad = np.tile(np.linspace(20, 235, 140, dtype=np.uint8), (140, 1))
        img[90:230, 90:230, 0] = grad
        img[90:230, 90:230, 1] = grad.T
        img[90:230, 90:230, 2] = 255 - grad
    return img


def _login(client, email: str, password: str, role: str) -> dict[str, str]:
    resp = client.post("/api/auth/login", json={"email": email, "password": password, "role": role})
    assert resp.status_code == 200, resp.text
    return {"Authorization": f"Bearer {resp.json()['access_token']}"}


def test_real_yunet_no_face_and_sface_aes_gcm_roundtrip():
    blank = np.full((320, 320, 3), 120, dtype=np.uint8)
    res, row, crop = fr.default_engine.validate_single_face(blank)
    assert res.face_detected is False
    assert res.face_count == 0
    assert res.quality_ok is False
    assert res.status_code == "no_face"
    assert row is None and crop is None

    # Real SFace feature extraction on 112x112 aligned crops
    crop_a1 = cv2.resize(_textured_face_image(101), (112, 112))
    crop_a2 = cv2.resize(_textured_face_image(101), (112, 112))
    crop_b = cv2.resize(_textured_face_image(202), (112, 112))

    vec_a1 = fr.default_engine.encode_crop(crop_a1)
    vec_a2 = fr.default_engine.encode_crop(crop_a2)
    vec_b = fr.default_engine.encode_crop(crop_b)
    assert vec_a1.shape == (128,)
    assert np.isclose(np.linalg.norm(vec_a1), 1.0, atol=1e-4)

    sid_a = uuid.uuid4()
    sid_b = uuid.uuid4()
    blob_a = fr.seal_embedding(sid_a, vec_a1)
    assert len(blob_a) > 12 + 128 * 4

    # AES-GCM authentication tag rejects decryption under a different student ID
    with pytest.raises(ValueError, match="integrity"):
        fr.unseal_embedding(sid_b, blob_a)

    unsealed_a = fr.unseal_embedding(sid_a, blob_a)
    assert np.allclose(unsealed_a, vec_a1, atol=1e-6)

    # Same face matches; unknown/different face is rejected; ambiguous ties require manual verification
    gallery = {sid_a: unsealed_a}
    matched = fr.match_embedding(vec_a2, gallery)
    assert matched["matched"] is True
    assert matched["student_id"] == sid_a

    unknown = fr.match_embedding(-vec_a1, gallery)
    assert unknown["matched"] is False
    assert unknown["status"] == "unknown"

    ambiguous = fr.match_embedding(vec_a1, {sid_a: vec_a1, sid_b: vec_a1})
    assert ambiguous["matched"] is False
    assert ambiguous["status"] == "uncertain_manual_verification"
    assert ambiguous["requires_manual_verification"] is True
    assert fr.match_embedding(vec_b, {})["status"] == "unknown"


def test_student_registration_batch_validation_and_face_workflow(client, monkeypatch):
    api, factory = client
    today = now_local().date()
    with factory() as db:
        dept = Department(code="CE", name="Computer Engineering")
        year = AcademicYear(label="2026-27", starts_on=date(2026, 6, 1), ends_on=date(2027, 5, 31), is_current=True)
        sem = Semester(number=6, name="Semester 6")
        admin = User(email="admin-face@example.com", password_hash=hash_password("admin-face-pass-123"), full_name="Admin Face", role=Role.ADMIN)
        hod_user = User(email="hod-face@example.com", password_hash=hash_password("hod-face-pass-123"), full_name="HOD Face", role=Role.HOD)
        fac_user = User(email="fac-face@example.com", password_hash=hash_password("fac-face-pass-123"), full_name="Fac Face", role=Role.FACULTY)
        db.add_all([dept, year, sem, admin, hod_user, fac_user])
        db.flush()

        div1 = Division(department_id=dept.id, academic_year_id=year.id, semester_id=sem.id, name="6CE1")
        div2 = Division(department_id=dept.id, academic_year_id=year.id, semester_id=sem.id, name="6CE2")
        db.add_all([div1, div2])
        db.flush()

        batch_a1 = Batch(division_id=div1.id, name="A1")
        batch_a2 = Batch(division_id=div2.id, name="A2")
        hod = HOD(user_id=hod_user.id, department_id=dept.id, employee_id="HOD-F1")
        fac = Faculty(user_id=fac_user.id, department_id=dept.id, employee_id="FAC-F1")
        subj = Subject(department_id=dept.id, code="CE301", name="Computer Vision")
        db.add_all([batch_a1, batch_a2, hod, fac, subj])
        db.flush()

        entry = TimetableEntry(
            faculty_id=fac.id,
            subject_id=subj.id,
            division_id=div1.id,
            academic_year_id=year.id,
            day_of_week=today.weekday(),
            starts_at=time(0, 0),
            ends_at=time(23, 59),
            active=True,
        )
        db.add(entry)
        db.commit()
        ids = {
            "div1": str(div1.id),
            "div2": str(div2.id),
            "batch_a1": str(batch_a1.id),
            "batch_a2": str(batch_a2.id),
            "entry": str(entry.id),
        }

    admin_h = _login(api, "admin-face@example.com", "admin-face-pass-123", "admin")
    hod_h = _login(api, "hod-face@example.com", "hod-face-pass-123", "hod")
    fac_h = _login(api, "fac-face@example.com", "fac-face-pass-123", "faculty")

    # 1. Batch-to-division mismatch is rejected
    bad_batch = api.post(
        "/api/students",
        headers=admin_h,
        json={
            "full_name": "Invalid Batch Student",
            "enrollment_number": "23CE099",
            "roll_number": "99",
            "division_id": ids["div1"],
            "batch_id": ids["batch_a2"],
        },
    )
    assert bad_batch.status_code == 422

    # 2. Register student properly with division 6CE1 & batch A1
    created = api.post(
        "/api/students",
        headers=admin_h,
        json={
            "full_name": "Aarav Patel",
            "enrollment_number": "23CE001",
            "roll_number": "1",
            "division_id": ids["div1"],
            "batch_id": ids["batch_a1"],
            "email": "aarav@example.com",
            "contact_number": "9876543210",
            "consent_given": True,
        },
    )
    assert created.status_code == 201, created.text
    student_id = created.json()["id"]
    assert created.json()["batch_name"] == "A1"
    assert created.json()["department_code"] == "CE"
    assert created.json()["face_enrollment_status"] == "consented_pending"

    # Duplicate enrollment number rejected
    dup = api.post(
        "/api/students",
        headers=admin_h,
        json={
            "full_name": "Duplicate Student",
            "enrollment_number": "23CE001",
            "roll_number": "2",
            "division_id": ids["div1"],
            "batch_id": ids["batch_a1"],
        },
    )
    assert dup.status_code == 409

    # Real frame validation rejects blank/no-face and invalid base64
    no_face_resp = api.post(
        "/api/students/face/validate",
        headers=admin_h,
        json={"image": _encode_png_b64(np.full((320, 320, 3), 120, dtype=np.uint8))},
    )
    assert no_face_resp.status_code == 200
    assert no_face_resp.json()["status_code"] == "no_face"
    assert api.post("/api/students/face/validate", headers=admin_h, json={"image": "not-base64!!!"}).status_code == 422

    # Non-admin cannot enroll or validate faces
    assert api.post("/api/students/face/validate", headers=hod_h, json={"image": "abc"}).status_code == 403
    assert api.post(f"/api/students/{student_id}/face-enroll", headers=fac_h, json={"consent_given": True, "frames": ["abc"]}).status_code == 403

    # Controlled face detector that returns our deterministic high-contrast synthetic faces
    # while running real SFace encoding + real quality checks + real AES-GCM encryption.
    def _mock_validate(self, frame):
        mean_b = float(frame.mean())
        if mean_b < 30:
            return (
                fr.FaceValidationResult(False, 0, False, "no_face", "No face detected.", 0.0),
                None,
                None,
            )
        if mean_b > 240:
            return (
                fr.FaceValidationResult(True, 2, False, "multiple_faces", "Multiple faces detected.", 0.0),
                None,
                None,
            )
        crop = cv2.resize(frame[90:230, 90:230], (112, 112))
        return (
            fr.FaceValidationResult(True, 1, True, "ready", "Face detected successfully. Ready to capture.", 0.91, 135.0, 95.0, 140, 0.96, (90, 90, 140, 140)),
            np.zeros(15, dtype=np.float32),
            crop,
        )

    def _mock_classroom(self, frame):
        res, _, crop = _mock_validate(self, frame)
        if not res.quality_ok or crop is None:
            return [(res, None)]
        return [(res, self.encode_crop(crop))]

    monkeypatch.setattr(fr.FaceEngine, "validate_single_face", _mock_validate)
    monkeypatch.setattr(fr.FaceEngine, "extract_all_faces_from_classroom", _mock_classroom)

    student_img = _encode_png_b64(_textured_face_image(11, variant=0))
    unknown_img = _encode_png_b64(_textured_face_image(99, brightness=110, variant=1))
    no_face_img = _encode_png_b64(np.full((320, 320, 3), 10, dtype=np.uint8))

    # Consent required
    assert api.post(
        f"/api/students/{student_id}/face-enroll",
        headers=admin_h,
        json={"consent_given": False, "frames": [student_img]},
    ).status_code == 422

    # Failed capture marks failed status cleanly
    failed = api.post(
        f"/api/students/{student_id}/face-enroll",
        headers=admin_h,
        json={"consent_given": True, "frames": [no_face_img]},
    )
    assert failed.status_code == 422
    assert api.get(f"/api/students/{student_id}", headers=admin_h).json()["face_enrollment_status"] == "failed"

    # Successful multi-sample enrollment
    enrolled = api.post(
        f"/api/students/{student_id}/face-enroll",
        headers=admin_h,
        json={"consent_given": True, "frames": [student_img, student_img]},
    )
    assert enrolled.status_code == 201, enrolled.text
    body = enrolled.json()
    assert body["face_enrollment_status"] == "enrolled"
    assert body["face_sample_count"] == 2
    assert "encrypted_embedding" not in body

    # Verify DB stores encrypted ciphertext (not plaintext float vector)
    with factory() as db:
        emb = db.query(StudentFaceEmbedding).filter_by(student_id=uuid.UUID(student_id)).one()
        assert emb.active is True
        assert emb.model_version == fr.MODEL_VERSION
        assert len(emb.encrypted_embedding) == 12 + 128 * 4 + 16

    # HOD student endpoint must not expose biometric status
    hod_list = api.get("/api/students", headers=hod_h).json()
    assert len(hod_list) == 1
    assert "face_enrollment_status" not in hod_list[0]
    assert hod_list[0]["batch_name"] == "A1"

    # Identity retrieval inside div1 returns Aarav Patel; outside division (div2) returns unknown; unknown face returns unknown
    match_resp = api.post(
        "/api/recognition/identify",
        headers=fac_h,
        json={"division_id": ids["div1"], "image": student_img},
    )
    assert match_resp.status_code == 200, match_resp.text
    assert match_resp.json()["matched"] is True
    assert match_resp.json()["student"]["student_id"] == student_id
    assert match_resp.json()["student"]["enrollment_number"] == "23CE001"
    assert match_resp.json()["student"]["batch_name"] == "A1"

    wrong_div_resp = api.post(
        "/api/recognition/identify",
        headers=admin_h,
        json={"division_id": ids["div2"], "image": student_img},
    )
    assert wrong_div_resp.status_code == 200
    assert wrong_div_resp.json()["matched"] is False
    assert wrong_div_resp.json()["status"] == "unknown"

    unknown_resp = api.post(
        "/api/recognition/identify",
        headers=fac_h,
        json={"division_id": ids["div1"], "image": unknown_img},
    )
    assert unknown_resp.status_code == 200
    assert unknown_resp.json()["matched"] is False
    assert unknown_resp.json()["status"] == "unknown"

    # Classroom attendance integration: single frame is unconfirmed; 2 frames confirm and mark PRESENT
    started = api.post(
        "/api/faculty/lectures",
        headers=fac_h,
        json={"timetable_entry_id": ids["entry"], "scheduled_date": today.isoformat(), "topic": "Face Rec"},
    )
    assert started.status_code == 201, started.text
    session_id = started.json()["id"]

    single_scan = api.post(
        f"/api/faculty/lectures/{session_id}/recognize-attendance",
        headers=fac_h,
        json={"frames": [student_img], "min_confirmations": 2},
    )
    assert single_scan.status_code == 200
    assert single_scan.json()["confirmed_students"] == []
    assert len(single_scan.json()["pending_manual_verification"]) == 1
    assert single_scan.json()["attendance"]["total_present"] == 0

    confirmed_scan = api.post(
        f"/api/faculty/lectures/{session_id}/recognize-attendance",
        headers=fac_h,
        json={"frames": [student_img, student_img], "min_confirmations": 2},
    )
    assert confirmed_scan.status_code == 200
    assert len(confirmed_scan.json()["confirmed_students"]) == 1
    assert confirmed_scan.json()["attendance"]["total_present"] == 1
    assert confirmed_scan.json()["attendance"]["present_students"][0]["recognition_status"] == "face_recognition"

    # Re-enroll and delete biometric data + verify audit trail
    reenroll = api.post(
        f"/api/students/{student_id}/face-reenroll",
        headers=admin_h,
        json={"consent_given": True, "frames": [student_img]},
    )
    assert reenroll.status_code == 200
    assert reenroll.json()["face_enrollment_status"] == "enrolled"

    deleted = api.delete(f"/api/students/{student_id}/face-data", headers=admin_h)
    assert deleted.status_code == 200
    assert deleted.json()["face_enrollment_status"] == "consented_pending"

    after_delete = api.post(
        "/api/recognition/identify",
        headers=fac_h,
        json={"division_id": ids["div1"], "image": student_img},
    )
    assert after_delete.json()["matched"] is False

    with factory() as db:
        actions = {log.action for log in db.query(AuditLog).all()}
        assert {"student.registered", "student.face_enrolled", "student.face_enrollment_failed", "student.face_reenrolled", "student.face_deleted", "attendance.face_recognized"} <= actions
