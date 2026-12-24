"""Modular face detection, quality validation, SFace embedding, AES-GCM storage, and division-scoped matching."""

from __future__ import annotations

import base64
import binascii
import os
import threading
import time
import uuid
from dataclasses import dataclass
from datetime import datetime, timezone
from pathlib import Path

import cv2
import numpy as np
from cryptography.exceptions import InvalidTag
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from fastapi import HTTPException
from sqlalchemy.orm import Session, joinedload

from app.core.config import settings
from app.models import (
    AuditLog,
    Batch,
    Department,
    Division,
    Student,
    StudentFaceConsent,
    StudentFaceEmbedding,
)

MODEL_VERSION = "sface-2021dec"
MAX_FRAME_BYTES = 5 * 1024 * 1024
MIN_FACE_PIXELS = 64
MIN_FRAME_RATIO = 0.12
MIN_BRIGHTNESS = 35.0
MAX_BRIGHTNESS = 220.0
MIN_SHARPNESS = 35.0
MIN_SAMPLE_CONSISTENCY = 0.48


@dataclass(slots=True)
class FaceValidationResult:
    face_detected: bool
    face_count: int
    quality_ok: bool
    status_code: str
    message: str
    quality_score: float
    brightness: float | None = None
    sharpness: float | None = None
    face_size_px: int | None = None
    detection_confidence: float | None = None
    bbox: tuple[int, int, int, int] | None = None


def unit_vector(values: np.ndarray) -> np.ndarray:
    """Normalize a 128-dim SFace feature vector to unit length in little-endian float32."""
    vec = np.asarray(values, dtype="<f4").flatten()
    norm = float(np.linalg.norm(vec))
    if vec.size != 128 or not np.isfinite(norm) or norm < 1e-6:
        raise ValueError("Invalid 128-d face embedding vector")
    return vec / norm


def decode_base64_image(data_url_or_b64: str) -> np.ndarray:
    """Decode a base64 JPEG/PNG frame (with or without data URL prefix) into a BGR ndarray."""
    payload = data_url_or_b64.strip()
    if not payload:
        raise HTTPException(422, "Empty camera frame submitted")
    if "," in payload and payload.startswith("data:"):
        payload = payload.split(",", 1)[1]
    if len(payload) > MAX_FRAME_BYTES * 2:
        raise HTTPException(413, "Camera frame exceeds 5 MB size limit")
    try:
        raw = base64.b64decode(payload, validate=True)
    except (binascii.Error, ValueError) as exc:
        raise HTTPException(422, "Invalid base64 image encoding") from exc
    if not raw or len(raw) > MAX_FRAME_BYTES:
        raise HTTPException(422, "Invalid or oversized image payload")
    buffer = np.frombuffer(raw, dtype=np.uint8)
    frame = cv2.imdecode(buffer, cv2.IMREAD_COLOR)
    if frame is None or frame.size == 0:
        raise HTTPException(422, "Unable to decode camera frame image")
    return frame


class FaceEngine:
    """Thread-safe wrapper around OpenCV YuNet detector and SFace recognizer."""

    def __init__(self, weights_dir: Path | None = None):
        self._weights_dir = weights_dir
        self._lock = threading.Lock()
        self._detector: cv2.FaceDetectorYN | None = None
        self._encoder: cv2.FaceRecognizerSF | None = None

    def _ensure_loaded(self) -> tuple[cv2.FaceDetectorYN, cv2.FaceRecognizerSF]:
        if self._detector is not None and self._encoder is not None:
            return self._detector, self._encoder
        weights = self._weights_dir or settings.resolved_face_weights_dir
        yunet_path = weights / "yunet.onnx"
        sface_path = weights / "sface.onnx"
        if not yunet_path.exists() or not sface_path.exists():
            raise HTTPException(
                503,
                "Face recognition model weights (yunet.onnx / sface.onnx) are not installed on the server",
            )
        self._detector = cv2.FaceDetectorYN.create(str(yunet_path), "", (320, 320), 0.85)
        self._encoder = cv2.FaceRecognizerSF.create(str(sface_path), "")
        return self._detector, self._encoder

    def detect_faces(self, frame: np.ndarray) -> np.ndarray:
        """Detect faces in a BGR image using YuNet."""
        with self._lock:
            detector, _ = self._ensure_loaded()
            height, width = frame.shape[:2]
            detector.setInputSize((width, height))
            _, rows = detector.detect(frame)
            if rows is None:
                return np.empty((0, 15), dtype=np.float32)
            return rows

    def validate_single_face(
        self, frame: np.ndarray
    ) -> tuple[FaceValidationResult, np.ndarray | None, np.ndarray | None]:
        """Validate single-face visibility, framing, lighting, and sharpness without mutating storage."""
        height, width = frame.shape[:2]
        with self._lock:
            detector, encoder = self._ensure_loaded()
            detector.setInputSize((width, height))
            _, rows = detector.detect(frame)

        face_count = 0 if rows is None else int(len(rows))
        if face_count == 0:
            return (
                FaceValidationResult(
                    face_detected=False,
                    face_count=0,
                    quality_ok=False,
                    status_code="no_face",
                    message="No face detected. Position your face clearly in front of the camera.",
                    quality_score=0.0,
                ),
                None,
                None,
            )
        if face_count > 1:
            return (
                FaceValidationResult(
                    face_detected=True,
                    face_count=face_count,
                    quality_ok=False,
                    status_code="multiple_faces",
                    message="Multiple faces detected. Ensure only the student is visible in frame.",
                    quality_score=0.0,
                ),
                None,
                None,
            )

        row = rows[0]
        x, y, w, h = [int(round(float(v))) for v in row[:4]]
        det_conf = float(row[-1])
        bbox = (x, y, w, h)
        min_dim = min(w, h)

        margin = 4
        if x < margin or y < margin or x + w > width - margin or y + h > height - margin:
            return (
                FaceValidationResult(
                    face_detected=True,
                    face_count=1,
                    quality_ok=False,
                    status_code="out_of_frame",
                    message="Face is partially outside the frame. Center your face inside the view.",
                    quality_score=0.2,
                    face_size_px=min_dim,
                    detection_confidence=round(det_conf, 3),
                    bbox=bbox,
                ),
                None,
                None,
            )

        min_required_px = max(MIN_FACE_PIXELS, int(min(width, height) * MIN_FRAME_RATIO))
        if min_dim < min_required_px:
            return (
                FaceValidationResult(
                    face_detected=True,
                    face_count=1,
                    quality_ok=False,
                    status_code="too_far",
                    message="Move closer to the camera so the face is clearly visible.",
                    quality_score=0.25,
                    face_size_px=min_dim,
                    detection_confidence=round(det_conf, 3),
                    bbox=bbox,
                ),
                None,
                None,
            )

        with self._lock:
            _, encoder = self._ensure_loaded()
            crop = encoder.alignCrop(frame, row)

        gray = cv2.cvtColor(crop, cv2.COLOR_BGR2GRAY)
        brightness = float(gray.mean())
        sharpness = float(cv2.Laplacian(gray, cv2.CV_64F).var())

        if brightness <= MIN_BRIGHTNESS:
            return (
                FaceValidationResult(
                    face_detected=True,
                    face_count=1,
                    quality_ok=False,
                    status_code="low_light",
                    message="Improve lighting. The face area is too dark for reliable enrollment.",
                    quality_score=0.3,
                    brightness=round(brightness, 1),
                    sharpness=round(sharpness, 1),
                    face_size_px=min_dim,
                    detection_confidence=round(det_conf, 3),
                    bbox=bbox,
                ),
                None,
                None,
            )

        if brightness >= MAX_BRIGHTNESS:
            return (
                FaceValidationResult(
                    face_detected=True,
                    face_count=1,
                    quality_ok=False,
                    status_code="overexposed",
                    message="Lighting is too bright or washed out. Reduce direct glare.",
                    quality_score=0.3,
                    brightness=round(brightness, 1),
                    sharpness=round(sharpness, 1),
                    face_size_px=min_dim,
                    detection_confidence=round(det_conf, 3),
                    bbox=bbox,
                ),
                None,
                None,
            )

        if sharpness < MIN_SHARPNESS:
            return (
                FaceValidationResult(
                    face_detected=True,
                    face_count=1,
                    quality_ok=False,
                    status_code="blurry",
                    message="Image is too blurry. Hold still and wait for camera focus.",
                    quality_score=0.35,
                    brightness=round(brightness, 1),
                    sharpness=round(sharpness, 1),
                    face_size_px=min_dim,
                    detection_confidence=round(det_conf, 3),
                    bbox=bbox,
                ),
                None,
                None,
            )

        brightness_score = 1.0 - min(1.0, abs(brightness - 127.5) / 110.0)
        sharpness_score = min(1.0, sharpness / 140.0)
        size_score = min(1.0, min_dim / 180.0)
        quality_score = round(
            0.35 * min(1.0, det_conf) + 0.25 * brightness_score + 0.25 * sharpness_score + 0.15 * size_score,
            3,
        )

        return (
            FaceValidationResult(
                face_detected=True,
                face_count=1,
                quality_ok=True,
                status_code="ready",
                message="Face detected successfully. Ready to capture.",
                quality_score=quality_score,
                brightness=round(brightness, 1),
                sharpness=round(sharpness, 1),
                face_size_px=min_dim,
                detection_confidence=round(det_conf, 3),
                bbox=bbox,
            ),
            row,
            crop,
        )

    def encode_crop(self, crop: np.ndarray) -> np.ndarray:
        """Generate a 128-d unit SFace embedding from an aligned face crop."""
        with self._lock:
            _, encoder = self._ensure_loaded()
            feature = encoder.feature(crop)
        return unit_vector(feature)

    def extract_all_faces_from_classroom(self, frame: np.ndarray) -> list[tuple[FaceValidationResult, np.ndarray | None]]:
        """Detect and encode all usable faces in a multi-person classroom frame."""
        height, width = frame.shape[:2]
        with self._lock:
            detector, encoder = self._ensure_loaded()
            detector.setInputSize((width, height))
            _, rows = detector.detect(frame)
            if rows is None:
                return []
            results: list[tuple[FaceValidationResult, np.ndarray | None]] = []
            for row in rows:
                x, y, w, h = [int(round(float(v))) for v in row[:4]]
                det_conf = float(row[-1])
                min_dim = min(w, h)
                bbox = (x, y, w, h)
                if min_dim < 48 or x < 0 or y < 0 or x + w > width or y + h > height:
                    results.append(
                        (
                            FaceValidationResult(
                                face_detected=True,
                                face_count=len(rows),
                                quality_ok=False,
                                status_code="low_resolution",
                                message="Face too small or clipped for reliable identification.",
                                quality_score=0.2,
                                face_size_px=min_dim,
                                detection_confidence=round(det_conf, 3),
                                bbox=bbox,
                            ),
                            None,
                        )
                    )
                    continue
                crop = encoder.alignCrop(frame, row)
                gray = cv2.cvtColor(crop, cv2.COLOR_BGR2GRAY)
                brightness = float(gray.mean())
                sharpness = float(cv2.Laplacian(gray, cv2.CV_64F).var())
                if not (MIN_BRIGHTNESS < brightness < MAX_BRIGHTNESS) or sharpness < 25.0:
                    results.append(
                        (
                            FaceValidationResult(
                                face_detected=True,
                                face_count=len(rows),
                                quality_ok=False,
                                status_code="poor_quality",
                                message="Face lighting or sharpness insufficient for identification.",
                                quality_score=0.25,
                                brightness=round(brightness, 1),
                                sharpness=round(sharpness, 1),
                                face_size_px=min_dim,
                                detection_confidence=round(det_conf, 3),
                                bbox=bbox,
                            ),
                            None,
                        )
                    )
                    continue
                vec = unit_vector(encoder.feature(crop))
                results.append(
                    (
                        FaceValidationResult(
                            face_detected=True,
                            face_count=len(rows),
                            quality_ok=True,
                            status_code="ready",
                            message="Usable face detected.",
                            quality_score=round(min(1.0, det_conf), 3),
                            brightness=round(brightness, 1),
                            sharpness=round(sharpness, 1),
                            face_size_px=min_dim,
                            detection_confidence=round(det_conf, 3),
                            bbox=bbox,
                        ),
                        vec,
                    )
                )
            return results


default_engine = FaceEngine()


def embedding_aad(student_id: uuid.UUID | str) -> bytes:
    """Bind ciphertext to the student's unique database ID and model version."""
    return f"{MODEL_VERSION}:{student_id}".encode("utf-8")


def seal_embedding(student_id: uuid.UUID | str, vector: np.ndarray) -> bytes:
    """Encrypt a 128-d unit vector with AES-256-GCM authenticated against student_id."""
    normalized = unit_vector(vector)
    nonce = os.urandom(12)
    ciphertext = AESGCM(settings.biometric_key_bytes).encrypt(
        nonce, normalized.tobytes(), embedding_aad(student_id)
    )
    return nonce + ciphertext


def unseal_embedding(student_id: uuid.UUID | str, blob: bytes) -> np.ndarray:
    """Decrypt and validate an encrypted face embedding for a specific student."""
    if len(blob) <= 12:
        raise ValueError("Corrupted encrypted biometric record")
    try:
        raw = AESGCM(settings.biometric_key_bytes).decrypt(
            blob[:12], blob[12:], embedding_aad(student_id)
        )
    except InvalidTag as exc:
        raise ValueError("Biometric integrity check failed") from exc
    return unit_vector(np.frombuffer(raw, dtype="<f4"))


def generate_enrollment_embedding(
    frames_b64: list[str], engine: FaceEngine = default_engine
) -> tuple[np.ndarray, float, int]:
    """Validate 1..5 captured frames, verify identity consistency, and aggregate into one unit vector."""
    if not frames_b64:
        raise HTTPException(422, "At least one captured face frame is required")
    vectors: list[np.ndarray] = []
    qualities: list[float] = []

    for index, raw_frame in enumerate(frames_b64, start=1):
        frame = decode_base64_image(raw_frame)
        validation, _, crop = engine.validate_single_face(frame)
        if not validation.quality_ok or crop is None:
            raise HTTPException(
                422,
                f"Sample {index}: {validation.message}",
            )
        vectors.append(engine.encode_crop(crop))
        qualities.append(validation.quality_score)

    if len(vectors) > 1:
        for i in range(len(vectors)):
            for j in range(i + 1, len(vectors)):
                sim = float(vectors[i] @ vectors[j])
                if sim < MIN_SAMPLE_CONSISTENCY:
                    raise HTTPException(
                        422,
                        "Captured face samples do not match the same person consistently. Please retake.",
                    )

    combined = unit_vector(np.mean(np.stack(vectors, axis=0), axis=0))
    mean_quality = round(float(sum(qualities) / len(qualities)), 3)
    return combined, mean_quality, len(vectors)


def enroll_student_face(
    db: Session,
    student: Student,
    frames_b64: list[str],
    consent_given: bool,
    actor_user_id: uuid.UUID,
    action: str = "student.face_enrolled",
    engine: FaceEngine = default_engine,
) -> StudentFaceEmbedding:
    """Record consent, extract/encrypt SFace embedding, and activate enrollment."""
    if not consent_given:
        raise HTTPException(422, "Student biometric consent must be confirmed before face enrollment")

    now = datetime.now(timezone.utc)
    try:
        embedding_vec, quality_score, sample_count = generate_enrollment_embedding(frames_b64, engine=engine)
    except HTTPException:
        student.face_enrollment_status = "failed"
        db.add(
            AuditLog(
                actor_user_id=actor_user_id,
                action="student.face_enrollment_failed",
                resource_type="student",
                resource_id=str(student.id),
            )
        )
        db.commit()
        raise

    sealed = seal_embedding(student.id, embedding_vec)
    db.add(
        StudentFaceConsent(
            student_id=student.id,
            recorded_by_user_id=actor_user_id,
            consent_given=True,
            recorded_at=now,
        )
    )

    record = db.query(StudentFaceEmbedding).filter_by(student_id=student.id).first()
    if record is None:
        record = StudentFaceEmbedding(
            student_id=student.id,
            encrypted_embedding=sealed,
            model_version=MODEL_VERSION,
            consent_recorded_at=now,
            active=True,
            sample_count=sample_count,
            quality_score=quality_score,
            enrolled_by_user_id=actor_user_id,
            created_at=now,
            updated_at=now,
        )
        db.add(record)
    else:
        record.encrypted_embedding = sealed
        record.model_version = MODEL_VERSION
        record.consent_recorded_at = now
        record.active = True
        record.sample_count = sample_count
        record.quality_score = quality_score
        record.enrolled_by_user_id = actor_user_id
        record.updated_at = now

    student.face_enrollment_status = "enrolled"
    db.add(
        AuditLog(
            actor_user_id=actor_user_id,
            action=action,
            resource_type="student",
            resource_id=str(student.id),
        )
    )
    db.commit()
    db.refresh(record)
    db.refresh(student)
    invalidate_division_gallery_cache(student.division_id)
    return record


def delete_student_face_data(
    db: Session,
    student: Student,
    actor_user_id: uuid.UUID,
    mark_reenroll: bool = False,
) -> None:
    """Remove stored biometric embedding for a student and audit the deletion."""
    existing = db.query(StudentFaceEmbedding).filter_by(student_id=student.id).first()
    if existing is not None:
        db.delete(existing)

    latest_consent = (
        db.query(StudentFaceConsent)
        .filter_by(student_id=student.id)
        .order_by(StudentFaceConsent.recorded_at.desc(), StudentFaceConsent.id.desc())
        .first()
    )
    if mark_reenroll:
        student.face_enrollment_status = "re_enrollment_required"
    elif latest_consent and not latest_consent.consent_given:
        student.face_enrollment_status = "consent_declined"
    elif latest_consent and latest_consent.consent_given:
        student.face_enrollment_status = "consented_pending"
    else:
        student.face_enrollment_status = "not_enrolled"

    db.add(
        AuditLog(
            actor_user_id=actor_user_id,
            action="student.face_reenrollment_requested" if mark_reenroll else "student.face_deleted",
            resource_type="student",
            resource_id=str(student.id),
        )
    )
    db.commit()
    invalidate_division_gallery_cache(student.division_id)


_gallery_cache_lock = threading.Lock()
_gallery_cache: dict[tuple[uuid.UUID, uuid.UUID | None], tuple[float, int, dict[uuid.UUID, np.ndarray], dict[uuid.UUID, dict]]] = {}
_GALLERY_CACHE_TTL_SECONDS = 15.0


def invalidate_division_gallery_cache(division_id: uuid.UUID | None = None) -> None:
    with _gallery_cache_lock:
        if division_id is None:
            _gallery_cache.clear()
        else:
            for key in [k for k in _gallery_cache if k[0] == division_id]:
                _gallery_cache.pop(key, None)


def load_division_gallery(
    db: Session,
    division_id: uuid.UUID,
    batch_id: uuid.UUID | None = None,
) -> tuple[dict[uuid.UUID, np.ndarray], dict[uuid.UUID, dict]]:
    """Decrypt active, consenting, enrolled embeddings strictly scoped to one division."""
    cache_key = (division_id, batch_id)
    if not os.getenv("PYTEST_CURRENT_TEST"):
        now_mono = time.monotonic()
        with _gallery_cache_lock:
            cached = _gallery_cache.get(cache_key)
            if cached and (now_mono - cached[0]) < _GALLERY_CACHE_TTL_SECONDS:
                return cached[2], cached[3]

    query = (
        db.query(Student, StudentFaceEmbedding, Division, Department, Batch)
        .join(StudentFaceEmbedding, StudentFaceEmbedding.student_id == Student.id)
        .join(Division, Division.id == Student.division_id)
        .join(Department, Department.id == Division.department_id)
        .outerjoin(Batch, Batch.id == Student.batch_id)
        .filter(
            Student.division_id == division_id,
            Student.is_active.is_(True),
            Student.face_enrollment_status == "enrolled",
            StudentFaceEmbedding.active.is_(True),
        )
    )
    if batch_id is not None:
        query = query.filter(Student.batch_id == batch_id)

    rows = query.all()
    if not rows:
        return {}, {}

    student_ids = [student.id for student, *_ in rows]
    latest_consents: dict[uuid.UUID, StudentFaceConsent] = {}
    for consent in (
        db.query(StudentFaceConsent)
        .filter(StudentFaceConsent.student_id.in_(student_ids))
        .order_by(StudentFaceConsent.recorded_at.desc(), StudentFaceConsent.id.desc())
        .all()
    ):
        latest_consents.setdefault(consent.student_id, consent)

    gallery: dict[uuid.UUID, np.ndarray] = {}
    identities: dict[uuid.UUID, dict] = {}
    for student, emb, division, department, batch in rows:
        consent = latest_consents.get(student.id)
        if consent is None or not consent.consent_given:
            continue
        try:
            vec = unseal_embedding(student.id, emb.encrypted_embedding)
        except ValueError:
            continue
        gallery[student.id] = vec
        identities[student.id] = {
            "student_id": student.id,
            "enrollment_number": student.enrollment_number,
            "roll_number": student.roll_number,
            "full_name": student.full_name,
            "department_id": department.id,
            "department_code": department.code,
            "department_name": department.name,
            "division_id": division.id,
            "division_name": division.name,
            "batch_id": batch.id if batch else None,
            "batch_name": batch.name if batch else None,
            "face_enrollment_status": student.face_enrollment_status,
        }
    with _gallery_cache_lock:
        _gallery_cache[cache_key] = (time.monotonic(), len(gallery), gallery, identities)
    return gallery, identities


def match_embedding(
    probe_vector: np.ndarray,
    gallery: dict[uuid.UUID, np.ndarray],
    threshold: float | None = None,
    margin: float | None = None,
) -> dict:
    """Match a probe vector against a scoped student gallery with strict threshold & margin checks."""
    eff_threshold = settings.face_match_threshold if threshold is None else threshold
    eff_margin = settings.face_match_margin if margin is None else margin

    if not gallery:
        return {
            "matched": False,
            "status": "unknown",
            "requires_manual_verification": False,
            "student_id": None,
            "confidence": None,
            "runner_up_gap": None,
            "message": "Unknown Student (no enrolled students in this division).",
        }

    probe = unit_vector(probe_vector)
    scores = sorted(
        ((float(probe @ ref), student_id) for student_id, ref in gallery.items()),
        reverse=True,
    )
    best_score, best_student_id = scores[0]
    gap = float(best_score - scores[1][0]) if len(scores) > 1 else None

    if best_score < eff_threshold:
        return {
            "matched": False,
            "status": "unknown",
            "requires_manual_verification": False,
            "student_id": None,
            "confidence": round(best_score, 4),
            "runner_up_gap": round(gap, 4) if gap is not None else None,
            "message": "Unknown Student",
        }

    if gap is not None and gap < eff_margin:
        return {
            "matched": False,
            "status": "uncertain_manual_verification",
            "requires_manual_verification": True,
            "student_id": None,
            "confidence": round(best_score, 4),
            "runner_up_gap": round(gap, 4),
            "message": "Low-confidence ambiguous match; manual verification required.",
        }

    return {
        "matched": True,
        "status": "matched",
        "requires_manual_verification": False,
        "student_id": best_student_id,
        "confidence": round(best_score, 4),
        "runner_up_gap": round(gap, 4) if gap is not None else None,
        "message": "Student identified.",
    }


def identify_student_in_division(
    db: Session,
    division_id: uuid.UUID,
    image_b64: str,
    batch_id: uuid.UUID | None = None,
    engine: FaceEngine = default_engine,
) -> dict:
    """Validate a single-face frame and retrieve matching student identity within the division."""
    frame = decode_base64_image(image_b64)
    validation, _, crop = engine.validate_single_face(frame)
    if not validation.quality_ok or crop is None:
        raise HTTPException(422, validation.message)

    probe = engine.encode_crop(crop)
    gallery, identities = load_division_gallery(db, division_id, batch_id=batch_id)
    match = match_embedding(probe, gallery)
    identity = identities.get(match["student_id"]) if match["matched"] and match["student_id"] else None
    return {
        "matched": match["matched"],
        "status": match["status"],
        "requires_manual_verification": match["requires_manual_verification"],
        "confidence": match["confidence"],
        "runner_up_gap": match["runner_up_gap"],
        "message": match["message"],
        "student": identity,
    }


def recognize_classroom_frames(
    db: Session,
    division_id: uuid.UUID,
    frames_b64: list[str],
    min_confirmations: int = 2,
    engine: FaceEngine = default_engine,
) -> dict:
    """Process 1..10 classroom frames against division-scoped gallery with temporal confirmation."""
    gallery, identities = load_division_gallery(db, division_id)
    hit_counts: dict[uuid.UUID, int] = {}
    best_confidence: dict[uuid.UUID, float] = {}
    uncertain_count = 0
    unknown_count = 0
    total_faces = 0

    for raw in frames_b64:
        frame = decode_base64_image(raw)
        faces = engine.extract_all_faces_from_classroom(frame)
        seen_in_frame: set[uuid.UUID] = set()
        for validation, vec in faces:
            total_faces += 1
            if not validation.quality_ok or vec is None:
                uncertain_count += 1
                continue
            match = match_embedding(vec, gallery)
            if match["matched"] and match["student_id"]:
                sid = match["student_id"]
                if sid not in seen_in_frame:
                    seen_in_frame.add(sid)
                    hit_counts[sid] = hit_counts.get(sid, 0) + 1
                    conf = float(match["confidence"] or 0.0)
                    best_confidence[sid] = max(best_confidence.get(sid, 0.0), conf)
            elif match["requires_manual_verification"]:
                uncertain_count += 1
            else:
                unknown_count += 1

    confirmed = [
        {**identities[sid], "confidence": round(best_confidence[sid], 4), "confirmations": count}
        for sid, count in hit_counts.items()
        if count >= min_confirmations and sid in identities
    ]
    unconfirmed = [
        {**identities[sid], "confidence": round(best_confidence[sid], 4), "confirmations": count}
        for sid, count in hit_counts.items()
        if count < min_confirmations and sid in identities
    ]
    return {
        "total_faces_detected": total_faces,
        "confirmed_students": confirmed,
        "pending_manual_verification": unconfirmed,
        "uncertain_detections": uncertain_count,
        "unknown_detections": unknown_count,
    }
