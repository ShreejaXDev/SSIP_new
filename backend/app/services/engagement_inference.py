"""Backend client, auto-starter, observable signal extractor, and temporal aggregator."""
import json
import os
import subprocess
import sys
import threading
import time
from datetime import datetime, timezone
from pathlib import Path
from statistics import mean
from urllib.parse import urlparse

import httpx
from sqlalchemy.orm import Session

from app.core.config import settings
from app.models import EngagementObservation, LectureSession
from app.services.face_recognition import decode_base64_image, default_engine

CANONICAL_LABELS = ("oriented", "diverted", "obscured")
INTERVAL_MARKS_MINUTES = (15, 30, 45, 60)
SCORING_FORMULA = (
    "Orientation Index = 100 × oriented_observations / valid_observations "
    "(MobileNetV2 baseline; returns insufficient_evidence when valid_observations = 0)"
)

_service_lock = threading.Lock()
_service_proc: subprocess.Popen | None = None
_service_starting = False
_service_last_error: str | None = None

_health_cache_lock = threading.Lock()
_health_cache: tuple[float, dict | None] | None = None
_service_unreachable_until = 0.0
_HEALTH_OK_TTL_SECONDS = 3.0
_UNREACHABLE_COOLDOWN_SECONDS = 10.0


def _as_aware(value: datetime) -> datetime:
    return value.replace(tzinfo=timezone.utc) if value.tzinfo is None else value


def _resolve_ml_python_and_script() -> tuple[Path, Path]:
    root = Path(__file__).resolve().parents[3]
    ml_dir = root / "ml_training"
    if sys.platform == "win32":
        py_path = ml_dir / ".venv" / "Scripts" / "python.exe"
    else:
        py_path = ml_dir / ".venv" / "bin" / "python"
    script_path = ml_dir / "pretrained_engagement_test" / "server.py"
    return py_path, script_path


def _probe_health(timeout: float = 1.0) -> dict | None:
    global _health_cache, _service_unreachable_until
    use_cache = not os.getenv("PYTEST_CURRENT_TEST")
    now_mono = time.monotonic()
    if use_cache:
        with _health_cache_lock:
            if now_mono < _service_unreachable_until:
                return None
            if _health_cache is not None and (now_mono - _health_cache[0]) < _HEALTH_OK_TTL_SECONDS:
                return _health_cache[1]
    url = f"{settings.engagement_service_url.rstrip('/')}/health"
    try:
        http_timeout = httpx.Timeout(timeout, connect=min(timeout, 0.4))
        with httpx.Client(timeout=http_timeout) as client:
            resp = client.get(url)
        data = resp.json() if resp.status_code == 200 else None
        if use_cache:
            with _health_cache_lock:
                if data is not None:
                    _health_cache = (time.monotonic(), data)
                    _service_unreachable_until = 0.0
                else:
                    _health_cache = None
                    _service_unreachable_until = time.monotonic() + _UNREACHABLE_COOLDOWN_SECONDS
        return data
    except Exception:
        if use_cache:
            with _health_cache_lock:
                _health_cache = None
                _service_unreachable_until = time.monotonic() + _UNREACHABLE_COOLDOWN_SECONDS
        return None


def start_engagement_service() -> None:
    """Start the local ML inference service in ml_training/.venv if configured and not already running."""
    global _service_proc, _service_starting, _service_last_error
    if not settings.engagement_auto_start or os.getenv("PYTEST_CURRENT_TEST"):
        return
    if not settings.resolved_engagement_weights_path.is_file():
        _service_last_error = "Pretrained MobileNetV2 weights not found."
        return
    py_path, script_path = _resolve_ml_python_and_script()
    if not py_path.is_file() or not script_path.is_file():
        _service_last_error = "ML virtual environment or inference server script not found."
        return
    if _probe_health(timeout=0.8) is not None:
        return

    parsed = urlparse(settings.engagement_service_url)
    host = parsed.hostname or "127.0.0.1"
    port = str(parsed.port or 8001)

    def _launch():
        global _service_proc, _service_starting, _service_last_error
        with _service_lock:
            if _probe_health(timeout=0.8) is not None:
                _service_starting = False
                return
            try:
                _service_starting = True
                _service_last_error = None
                _service_proc = subprocess.Popen(
                    [str(py_path), str(script_path), "--host", host, "--port", port],
                    cwd=str(script_path.parent.parent),
                    stdout=subprocess.DEVNULL,
                    stderr=subprocess.PIPE,
                )
            except Exception as exc:
                _service_last_error = f"Failed to start ML inference service: {exc}"
                _service_starting = False
                return

        deadline = time.time() + 25.0
        while time.time() < deadline:
            if _service_proc and _service_proc.poll() is not None:
                err = ""
                try:
                    err = (_service_proc.stderr.read() or b"").decode("utf-8", errors="ignore").strip()
                except Exception:
                    pass
                _service_last_error = f"ML inference service exited early: {err or _service_proc.returncode}"
                _service_starting = False
                return
            if _probe_health(timeout=0.8) is not None:
                _service_starting = False
                _service_last_error = None
                return
            time.sleep(0.5)
        _service_starting = False

    threading.Thread(target=_launch, daemon=True, name="engagement-ml-starter").start()


def stop_engagement_service() -> None:
    """Terminate the managed ML inference subprocess on backend shutdown."""
    global _service_proc
    with _service_lock:
        if _service_proc is not None and _service_proc.poll() is None:
            _service_proc.terminate()
            try:
                _service_proc.wait(timeout=5)
            except Exception:
                _service_proc.kill()
        _service_proc = None


def get_engagement_service_health() -> dict:
    """Query the local MobileNetV2 inference service without fabricating readiness."""
    weights_exist = settings.resolved_engagement_weights_path.is_file()
    data = _probe_health(timeout=1.5)
    if data is not None:
        model_loaded = bool(data.get("model_loaded"))
        return {
            "configured": True,
            "service_reachable": True,
            "service_running": True,
            "model_loaded": model_loaded,
            "status": "ready" if model_loaded else "initializing",
            "model_version": data.get("model_version", settings.engagement_model_version),
            "device": data.get("device", settings.engagement_device),
            "frames_processed": data.get("frames_processed", 0),
            "avg_latency_ms": data.get("avg_latency_ms"),
            "last_error": None,
            "category": "insufficient_evidence",
            "confidence": None,
            "message": "Pretrained MobileNetV2 inference service is running and model is loaded.",
        }
    if _service_starting:
        return {
            "configured": weights_exist,
            "service_reachable": False,
            "service_running": False,
            "model_loaded": False,
            "status": "starting",
            "model_version": settings.engagement_model_version,
            "device": settings.engagement_device,
            "last_error": _service_last_error,
            "category": "insufficient_evidence",
            "confidence": None,
            "message": "ML inference service is starting and loading pretrained MobileNetV2 weights…",
        }
    return {
        "configured": weights_exist,
        "service_reachable": False,
        "service_running": False,
        "model_loaded": False,
        "status": "service_unavailable" if weights_exist else "weights_missing",
        "model_version": settings.engagement_model_version,
        "device": settings.engagement_device,
        "last_error": _service_last_error,
        "category": "insufficient_evidence",
        "confidence": None,
        "message": (
            _service_last_error
            or (
                "Engagement weights found, but the local ML inference service is not running."
                if weights_exist
                else "Pretrained MobileNetV2 weights not found; returning insufficient_evidence."
            )
        ),
    }


def extract_observable_face_signals(image_b64: str) -> dict:
    """Extract anonymous face visibility and basic YuNet head-orientation cues (no identity, no emotion)."""
    try:
        frame = decode_base64_image(image_b64)
        faces = default_engine.detect_faces(frame)
    except Exception:
        return {
            "faces_detected": 0,
            "face_visible_count": 0,
            "face_confidence_mean": None,
            "head_orientation": "unavailable",
            "gaze_direction": "not_implemented",
        }
    if len(faces) == 0:
        return {
            "faces_detected": 0,
            "face_visible_count": 0,
            "face_confidence_mean": None,
            "head_orientation": "unavailable",
            "gaze_direction": "not_implemented",
        }

    confs = []
    forward_count = 0
    oriented_checked = 0
    for row in faces:
        conf = float(row[14]) if len(row) > 14 else 0.0
        confs.append(conf)
        # YuNet landmarks: right_eye=(4,5), left_eye=(6,7), nose=(8,9)
        if len(row) >= 10:
            ex1, ex2, nose_x = float(row[4]), float(row[6]), float(row[8])
            span = abs(ex2 - ex1)
            if span > 4.0:
                ratio = (nose_x - min(ex1, ex2)) / span
                oriented_checked += 1
                if 0.25 <= ratio <= 0.75:
                    forward_count += 1

    visible_count = sum(1 for c in confs if c >= 0.6)
    head_orientation = (
        "facing_forward"
        if oriented_checked > 0 and forward_count >= (oriented_checked / 2.0)
        else "turned"
        if oriented_checked > 0
        else "unavailable"
    )
    return {
        "faces_detected": int(len(faces)),
        "face_visible_count": int(visible_count),
        "face_confidence_mean": round(mean(confs), 3) if confs else None,
        "head_orientation": head_orientation,
        "gaze_direction": "not_implemented",
    }


def analyze_classroom_engagement_frame(
    image_b64: str,
    max_people: int | None = None,
    skip_face_signals: bool = False,
) -> dict:
    """Run anonymous person-crop MobileNetV2 inference plus observable face cues."""
    global _health_cache, _service_unreachable_until
    face_signals = (
        {
            "faces_detected": 0,
            "face_visible_count": 0,
            "face_confidence_mean": None,
            "head_orientation": "unavailable",
            "gaze_direction": "not_implemented",
        }
        if skip_face_signals
        else extract_observable_face_signals(image_b64)
    )
    use_cache = not os.getenv("PYTEST_CURRENT_TEST")
    if use_cache:
        with _health_cache_lock:
            if time.monotonic() < _service_unreachable_until:
                return _error_result(
                    "Engagement inference unavailable: local ML service offline (retrying automatically)",
                    face_signals,
                )
    url = f"{settings.engagement_service_url.rstrip('/')}/infer"
    payload = {
        "image": image_b64,
        "max_people": max_people or settings.engagement_max_people,
    }
    try:
        http_timeout = httpx.Timeout(settings.engagement_service_timeout_seconds, connect=0.5)
        with httpx.Client(timeout=http_timeout) as client:
            resp = client.post(url, json=payload)
        if resp.status_code != 200:
            detail = (
                resp.json().get("detail")
                if resp.headers.get("content-type", "").startswith("application/json")
                else resp.text
            )
            return _error_result(f"ML service HTTP {resp.status_code}: {detail}", face_signals)
        data = resp.json()
        if use_cache:
            with _health_cache_lock:
                _service_unreachable_until = 0.0
        return {
            "model_version": data.get("model_version", settings.engagement_model_version),
            "device": data.get("device", settings.engagement_device),
            "people_detected": int(data.get("people_detected", 0)),
            "valid_crops": int(data.get("valid_crops", 0)),
            "rejected_crops": int(data.get("rejected_crops", 0)),
            "counts": {
                label: int((data.get("counts") or {}).get(label, 0))
                for label in CANONICAL_LABELS
            },
            "mean_probabilities": data.get("mean_probabilities"),
            "mean_confidence": data.get("mean_confidence"),
            "evidence_status": data.get("evidence_status", "insufficient_evidence"),
            "body_indicators": data.get("body_indicators") or {},
            "face_indicators": face_signals,
            "people": data.get("people") or [],
            "detection_ms": float(data.get("detection_ms", 0.0)),
            "inference_ms": float(data.get("inference_ms", 0.0)),
            "total_ms": float(data.get("total_ms", 0.0)),
            "fps": float(data.get("fps", 0.0)),
            "error": None,
        }
    except httpx.TimeoutException:
        if use_cache:
            with _health_cache_lock:
                _health_cache = None
                _service_unreachable_until = time.monotonic() + _UNREACHABLE_COOLDOWN_SECONDS
        return _error_result("Engagement inference timed out", face_signals)
    except Exception as exc:
        if use_cache:
            with _health_cache_lock:
                _health_cache = None
                _service_unreachable_until = time.monotonic() + _UNREACHABLE_COOLDOWN_SECONDS
        return _error_result(f"Engagement inference unavailable: {exc}", face_signals)


def _error_result(message: str, face_signals: dict | None = None) -> dict:
    return {
        "model_version": settings.engagement_model_version,
        "device": settings.engagement_device,
        "people_detected": 0,
        "valid_crops": 0,
        "rejected_crops": 0,
        "counts": {label: 0 for label in CANONICAL_LABELS},
        "mean_probabilities": None,
        "mean_confidence": None,
        "evidence_status": "error",
        "body_indicators": {},
        "face_indicators": face_signals or {
            "faces_detected": 0,
            "face_visible_count": 0,
            "face_confidence_mean": None,
            "head_orientation": "unavailable",
            "gaze_direction": "not_implemented",
        },
        "detection_ms": 0.0,
        "inference_ms": 0.0,
        "total_ms": 0.0,
        "fps": 0.0,
        "error": message,
    }


def record_anonymous_engagement_observation(
    db: Session,
    session: LectureSession,
    inference: dict,
    observed_at: datetime | None = None,
) -> EngagementObservation | None:
    """Persist an anonymous classroom-level observation (student_id is always None)."""
    if inference.get("evidence_status") == "error":
        return None
    now = _as_aware(observed_at or datetime.now(timezone.utc))
    min_gap_seconds = max(0.5, (settings.engagement_interval_ms / 1000.0) * 0.45)
    latest = (
        db.query(EngagementObservation)
        .filter(
            EngagementObservation.lecture_session_id == session.id,
            EngagementObservation.student_id.is_(None),
        )
        .order_by(EngagementObservation.observed_at.desc())
        .first()
    )
    if latest and (now - _as_aware(latest.observed_at)).total_seconds() < min_gap_seconds:
        return None

    people_detected = int(inference.get("people_detected", 0))
    valid_crops = int(inference.get("valid_crops", 0))
    rejected_crops = int(inference.get("rejected_crops", 0))
    counts = inference.get("counts") or {}
    oriented_count = int(counts.get("oriented", 0))
    diverted_count = int(counts.get("diverted", 0))
    obscured_count = int(counts.get("obscured", 0))

    score = round(oriented_count / valid_crops, 4) if valid_crops > 0 else None
    quality = round(valid_crops / people_detected, 4) if people_detected > 0 else None
    indicators = {
        "people_detected": people_detected,
        "valid_crops": valid_crops,
        "rejected_crops": rejected_crops,
        "oriented_count": oriented_count,
        "diverted_count": diverted_count,
        "obscured_count": obscured_count,
        "mean_probabilities": inference.get("mean_probabilities"),
        "body_indicators": inference.get("body_indicators") or {},
        "face_indicators": inference.get("face_indicators") or {},
        "detection_ms": inference.get("detection_ms", 0.0),
        "inference_ms": inference.get("inference_ms", 0.0),
        "total_ms": inference.get("total_ms", 0.0),
        "fps": inference.get("fps", 0.0),
        "model_version": inference.get("model_version", settings.engagement_model_version),
        "evidence_status": inference.get("evidence_status", "insufficient_evidence"),
    }
    obs = EngagementObservation(
        lecture_session_id=session.id,
        student_id=None,
        observed_at=now,
        score=score,
        confidence=inference.get("mean_confidence"),
        quality=quality,
        indicators_json=json.dumps(indicators, separators=(",", ":")),
        tracker_id=str(inference.get("model_version", settings.engagement_model_version))[:80],
    )
    db.add(obs)
    db.flush()
    return obs


def _parse_indicators(obs: EngagementObservation) -> dict:
    try:
        data = json.loads(obs.indicators_json or "{}")
        return data if isinstance(data, dict) else {}
    except (TypeError, json.JSONDecodeError):
        return {}


def _summarize_rows(rows: list[tuple[EngagementObservation, dict]]) -> dict:
    total_obs = len(rows)
    if total_obs == 0:
        return {
            "total_observations": 0,
            "eligible_observations": 0,
            "avg_people_detected": 0.0,
            "total_valid_crops": 0,
            "total_rejected_crops": 0,
            "counts": {"oriented": 0, "diverted": 0, "obscured": 0},
            "proportions": {
                "oriented": 0.0,
                "diverted": 0.0,
                "obscured": 0.0,
                "insufficient_evidence": 1.0,
            },
            "orientation_index": None,
            "diverted_percentage": None,
            "obscured_percentage": None,
            "evidence_coverage_percentage": 0.0,
            "avg_latency_ms": None,
            "avg_fps": None,
            "status": "insufficient_evidence",
        }

    eligible_obs = sum(1 for _, ind in rows if int(ind.get("valid_crops", 0)) > 0)
    total_people = sum(int(ind.get("people_detected", 0)) for _, ind in rows)
    total_valid = sum(int(ind.get("valid_crops", 0)) for _, ind in rows)
    total_rejected = sum(int(ind.get("rejected_crops", 0)) for _, ind in rows)
    oriented = sum(int(ind.get("oriented_count", 0)) for _, ind in rows)
    diverted = sum(int(ind.get("diverted_count", 0)) for _, ind in rows)
    obscured = sum(int(ind.get("obscured_count", 0)) for _, ind in rows)

    total_decisions = total_valid + total_rejected
    latencies = [float(ind["total_ms"]) for _, ind in rows if ind.get("total_ms") is not None]
    fps_vals = [float(ind["fps"]) for _, ind in rows if ind.get("fps")]

    if total_decisions > 0:
        proportions = {
            "oriented": round(oriented / total_decisions, 4),
            "diverted": round(diverted / total_decisions, 4),
            "obscured": round(obscured / total_decisions, 4),
            "insufficient_evidence": round(total_rejected / total_decisions, 4),
        }
        coverage_pct = round(100.0 * total_valid / total_decisions, 1)
    else:
        proportions = {
            "oriented": 0.0,
            "diverted": 0.0,
            "obscured": 0.0,
            "insufficient_evidence": 1.0,
        }
        coverage_pct = 0.0

    # Combined Classroom Orientation Index = 100 * oriented / valid (None if no valid observations)
    if total_valid > 0:
        orientation_index = round(100.0 * oriented / total_valid, 1)
        diverted_pct = round(100.0 * diverted / total_valid, 1)
        obscured_pct = round(100.0 * obscured / total_valid, 1)
    else:
        orientation_index = None
        diverted_pct = None
        obscured_pct = None

    return {
        "total_observations": total_obs,
        "eligible_observations": eligible_obs,
        "avg_people_detected": round(total_people / total_obs, 2),
        "total_valid_crops": total_valid,
        "total_rejected_crops": total_rejected,
        "counts": {"oriented": oriented, "diverted": diverted, "obscured": obscured},
        "proportions": proportions,
        "orientation_index": orientation_index,
        "diverted_percentage": diverted_pct,
        "obscured_percentage": obscured_pct,
        "evidence_coverage_percentage": coverage_pct,
        "avg_latency_ms": round(mean(latencies), 2) if latencies else None,
        "avg_fps": round(mean(fps_vals), 2) if fps_vals else None,
        "status": "available" if total_valid > 0 else "insufficient_evidence",
    }


def _aggregate_signals(rows: list[tuple[EngagementObservation, dict]]) -> tuple[dict, dict]:
    face_counts = []
    face_confs = []
    forward_hits = 0
    orientation_total = 0
    kpts = []
    upright_shoulders = 0
    expr_scores = []
    expr_labels = []

    for _, ind in rows:
        face = ind.get("face_indicators") or {}
        if "faces_detected" in face:
            face_counts.append(int(face["faces_detected"]))
        if face.get("face_confidence_mean") is not None:
            face_confs.append(float(face["face_confidence_mean"]))
        if face.get("head_orientation") in ("facing_forward", "turned"):
            orientation_total += 1
            if face["head_orientation"] == "facing_forward":
                forward_hits += 1

        body = ind.get("body_indicators") or {}
        if body.get("avg_visible_keypoints") is not None:
            kpts.append(float(body["avg_visible_keypoints"]))
        if body.get("upright_shoulders_visible_count") is not None:
            upright_shoulders += int(body["upright_shoulders_visible_count"])
        if body.get("mean_expression_score") is not None:
            expr_scores.append(float(body["mean_expression_score"]))
        if body.get("dominant_expression"):
            expr_labels.append(str(body["dominant_expression"]))

    face_summary = {
        "avg_faces_detected": round(mean(face_counts), 2) if face_counts else None,
        "avg_face_confidence": round(mean(face_confs), 3) if face_confs else None,
        "head_orientation_forward_pct": (
            round(100.0 * forward_hits / orientation_total, 1) if orientation_total else None
        ),
        "dominant_expression": max(set(expr_labels), key=expr_labels.count) if expr_labels else None,
        "mean_expression_score": round(mean(expr_scores), 1) if expr_scores else None,
        "gaze_direction": "not_implemented",
    }
    body_summary = {
        "avg_visible_keypoints": round(mean(kpts), 2) if kpts else None,
        "upright_shoulders_visible_total": upright_shoulders,
    }
    return face_summary, body_summary


def aggregate_classroom_engagement(db: Session, session: LectureSession) -> dict:
    """Aggregate anonymous classroom observations and compute 15/30/45/60-min windows."""
    observations = (
        db.query(EngagementObservation)
        .filter(
            EngagementObservation.lecture_session_id == session.id,
            EngagementObservation.student_id.is_(None),
        )
        .order_by(EngagementObservation.observed_at.asc())
        .all()
    )
    rows = [(obs, _parse_indicators(obs)) for obs in observations]
    summary = _summarize_rows(rows)
    face_summary, body_summary = _aggregate_signals(rows)

    start_ref = _as_aware(session.started_at) if session.started_at else (
        _as_aware(observations[0].observed_at) if observations else None
    )
    end_ref = _as_aware(session.ended_at) if session.ended_at else datetime.now(timezone.utc)
    elapsed_minutes = (
        max(0.0, (end_ref - start_ref).total_seconds() / 60.0)
        if start_ref is not None
        else 0.0
    )

    time_windows = []
    for mark in INTERVAL_MARKS_MINUTES:
        window_start = mark - 15
        if elapsed_minutes < mark:
            time_windows.append({
                "interval_minutes": mark,
                "label": f"{window_start}–{mark} min",
                "completed": False,
                "status": "interval_not_reached",
                "total_observations": 0,
                "eligible_observations": 0,
                "avg_people_detected": None,
                "valid_crop_count": None,
                "rejected_crop_count": None,
                "orientation_index": None,
                "oriented_proportion": None,
                "diverted_proportion": None,
                "obscured_proportion": None,
                "insufficient_evidence_proportion": None,
            })
            continue

        window_rows = [
            (obs, ind)
            for obs, ind in rows
            if start_ref is not None
            and window_start <= (_as_aware(obs.observed_at) - start_ref).total_seconds() / 60.0 < mark
        ]
        win_summary = _summarize_rows(window_rows)
        has_obs = win_summary["total_observations"] > 0
        time_windows.append({
            "interval_minutes": mark,
            "label": f"{window_start}–{mark} min",
            "completed": True,
            "status": win_summary["status"] if has_obs else "no_observations",
            "total_observations": win_summary["total_observations"],
            "eligible_observations": win_summary["eligible_observations"],
            "avg_people_detected": win_summary["avg_people_detected"] if has_obs else None,
            "valid_crop_count": win_summary["total_valid_crops"] if has_obs else 0,
            "rejected_crop_count": win_summary["total_rejected_crops"] if has_obs else 0,
            "orientation_index": win_summary["orientation_index"] if has_obs else None,
            "oriented_proportion": win_summary["proportions"]["oriented"] if has_obs else None,
            "diverted_proportion": win_summary["proportions"]["diverted"] if has_obs else None,
            "obscured_proportion": win_summary["proportions"]["obscured"] if has_obs else None,
            "insufficient_evidence_proportion": win_summary["proportions"]["insufficient_evidence"] if has_obs else None,
        })

    model_version = (
        rows[-1][1].get("model_version")
        if rows
        else settings.engagement_model_version
    )
    latest = None
    if rows:
        last_obs, last_ind = rows[-1]
        latest = {
            "observed_at": last_obs.observed_at,
            "people_detected": last_ind.get("people_detected", 0),
            "valid_crops": last_ind.get("valid_crops", 0),
            "rejected_crops": last_ind.get("rejected_crops", 0),
            "counts": {
                "oriented": last_ind.get("oriented_count", 0),
                "diverted": last_ind.get("diverted_count", 0),
                "obscured": last_ind.get("obscured_count", 0),
            },
            "mean_probabilities": last_ind.get("mean_probabilities"),
            "face_indicators": last_ind.get("face_indicators") or {},
            "body_indicators": last_ind.get("body_indicators") or {},
            "latency_ms": last_ind.get("total_ms"),
            "fps": last_ind.get("fps"),
            "evidence_status": last_ind.get("evidence_status", "insufficient_evidence"),
        }

    return {
        **summary,
        **_combined_score_breakdown(summary, face_summary, body_summary),
        "scoring_formula": SCORING_FORMULA,
        "face_indicators": face_summary,
        "body_indicators": body_summary,
        "model_version": model_version,
        "elapsed_minutes": round(elapsed_minutes, 2),
        "latest_observation": latest,
        "time_windows": time_windows,
    }


def _combined_score_breakdown(summary: dict, face_summary: dict, body_summary: dict) -> dict:
    body_score = summary.get("orientation_index")
    face_score = face_summary.get("head_orientation_forward_pct")
    expr_score = face_summary.get("mean_expression_score")
    avg_kpts = body_summary.get("avg_visible_keypoints")
    posture_score = round(100.0 * min(1.0, avg_kpts / 17.0), 1) if avg_kpts is not None else None
    components = [s for s in (body_score, face_score, expr_score, posture_score) if s is not None]
    combined = round(mean(components), 1) if components else None
    return {
        "combined_score": combined,
        "score_breakdown": {
            "body_gesture_score": body_score,
            "face_cue_score": face_score,
            "expression_score": expr_score,
            "posture_movement_score": posture_score,
        },
    }


def match_face_to_person_crop(
    face_bbox: list[int] | None,
    people: list[dict],
    head_orientation: str = "unavailable",
) -> dict:
    """Compute an individual's observable activity score by matching their face box to a person crop."""
    matched_person = None
    if face_bbox and len(face_bbox) == 4 and people:
        fx, fy, fw, fh = face_bbox
        cx, cy = fx + fw / 2.0, fy + fh / 2.0
        best_area = float("inf")
        for p in people:
            box = p.get("box")
            if not box or len(box) != 4:
                continue
            x1, y1, x2, y2 = box
            if x1 <= cx <= x2 and y1 <= cy <= y2:
                area = (x2 - x1) * (y2 - y1)
                if area < best_area:
                    best_area = area
                    matched_person = p

    body_score = None
    posture_score = None
    expr_score = None
    expr_label = None
    if matched_person:
        probs = matched_person.get("probabilities") or {}
        if matched_person.get("label") in CANONICAL_LABELS and "oriented" in probs:
            body_score = round(float(probs["oriented"]) * 100.0, 1)
        vis_pts = matched_person.get("visible_points")
        if isinstance(vis_pts, (int, float)):
            posture_score = round(100.0 * min(1.0, float(vis_pts) / 17.0), 1)
        if isinstance(matched_person.get("expression_score"), (int, float)):
            expr_score = float(matched_person["expression_score"])
            expr_label = matched_person.get("expression")

    face_score = (
        100.0
        if head_orientation == "facing_forward"
        else 55.0
        if head_orientation == "turned"
        else None
    )
    components = [s for s in (body_score, face_score, expr_score, posture_score) if s is not None]
    if not components:
        return {
            "combined_score": None,
            "category": "insufficient_evidence",
            "confidence": None,
            "breakdown": {},
        }
    combined = round(mean(components), 1)
    category = "high" if combined >= 75.0 else "moderate" if combined >= 45.0 else "low"
    return {
        "combined_score": combined,
        "category": category,
        "confidence": round(combined / 100.0, 4),
        "breakdown": {
            "body_gesture_score": body_score,
            "face_cue_score": face_score,
            "expression_score": expr_score,
            "expression": expr_label,
            "posture_movement_score": posture_score,
        },
    }
