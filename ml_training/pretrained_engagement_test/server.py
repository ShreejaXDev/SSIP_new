"""Local HTTP inference service wrapping the validated MobileNetV2 + YOLO11n-pose pipeline."""
import argparse
import base64
import json
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

import cv2
import numpy as np

from config import InferenceConfig
from runtime import LABELS, Quality, Runtime, load_quality

EXPRESSION_LABELS = ("angry", "disgust", "fear", "happy", "neutral", "sad", "surprise")
EXPRESSION_ENGAGEMENT_WEIGHTS = {
    "neutral": 90.0,
    "happy": 95.0,
    "surprise": 85.0,
    "fear": 50.0,
    "angry": 40.0,
    "sad": 30.0,
    "disgust": 30.0,
}


class InferenceEngine:
    """Thread-safe singleton wrapper that keeps MobileNetV2 and YOLO11n-pose loaded in memory."""

    def __init__(self, config: InferenceConfig, quality: Quality | None = None):
        self.config = config
        self.device = config.resolve_device()
        self.runtime = Runtime(quality=quality or Quality(), threads=config.threads, weights=config.weights_path)
        if self.device != "cpu":
            self.runtime.model = self.runtime.model.to(self.device)
        self.expression_model = None
        self.expression_transform = None
        expr_path = Path(config.weights_path).parent / "expression_mobilenetv2.pth"
        if expr_path.is_file():
            from torchvision import models, transforms
            import torch
            m = models.mobilenet_v2(weights=None)
            m.classifier[1] = torch.nn.Linear(1280, len(EXPRESSION_LABELS))
            m.load_state_dict(torch.load(expr_path, map_location=self.device, weights_only=True), strict=True)
            m.to(self.device).eval()
            self.expression_model = m
            self.expression_transform = transforms.Compose([
                transforms.ToPILImage(),
                transforms.Resize((112, 112)),
                transforms.ToTensor(),
                transforms.Normalize([0.485, 0.456, 0.406], [0.229, 0.224, 0.225]),
            ])
        self._lock = threading.Lock()
        self.frames_processed = 0
        self.last_latency_ms = 0.0
        self.total_latency_ms = 0.0
        self.started_at = time.time()

    def _classify_crop(self, bgr: np.ndarray) -> dict:
        if self.device == "cpu":
            return self.runtime.classify(bgr)
        rgb = cv2.cvtColor(bgr, cv2.COLOR_BGR2RGB)
        tensor = self.runtime.transform(rgb).unsqueeze(0).to(self.device)
        start = time.perf_counter()
        with self.runtime.torch.inference_mode():
            probabilities = self.runtime.model(tensor).softmax(dim=1)[0].detach().cpu().tolist()
        elapsed = (time.perf_counter() - start) * 1000
        index = int(np.argmax(probabilities))
        return {
            "label": LABELS[index],
            "confidence": probabilities[index],
            "probabilities": dict(zip(LABELS, probabilities)),
            "inference_ms": elapsed,
        }

    def _classify_expression(self, frame: np.ndarray, head_xy: np.ndarray | None, head_conf: np.ndarray | None) -> dict | None:
        if self.expression_model is None or head_xy is None or head_conf is None:
            return None
        pts = head_xy[:5]
        confs = head_conf[:5]
        valid = pts[confs >= 0.4]
        if len(valid) < 2:
            return None
        x_min, y_min = valid.min(axis=0)
        x_max, y_max = valid.max(axis=0)
        span = max(32.0, max(x_max - x_min, y_max - y_min) * 1.8)
        cx, cy = (x_min + x_max) / 2.0, (y_min + y_max) / 2.0
        h, w = frame.shape[:2]
        x1 = max(0, int(cx - span * 0.55))
        y1 = max(0, int(cy - span * 0.65))
        x2 = min(w, int(cx + span * 0.55))
        y2 = min(h, int(cy + span * 0.55))
        if x2 - x1 < 20 or y2 - y1 < 20:
            return None
        rgb = cv2.cvtColor(frame[y1:y2, x1:x2], cv2.COLOR_BGR2RGB)
        tensor = self.expression_transform(rgb).unsqueeze(0).to(self.device)
        with self.runtime.torch.inference_mode():
            probs = self.expression_model(tensor).softmax(dim=1)[0].detach().cpu().tolist()
        idx = int(np.argmax(probs))
        expr_score = sum(p * EXPRESSION_ENGAGEMENT_WEIGHTS[lbl] for p, lbl in zip(probs, EXPRESSION_LABELS))
        return {
            "expression": EXPRESSION_LABELS[idx],
            "expression_confidence": round(float(probs[idx]), 4),
            "expression_score": round(float(expr_score), 1),
        }

    def infer_frame(self, frame: np.ndarray, max_people: int | None = None) -> dict:
        if frame is None or frame.ndim != 3 or frame.shape[2] != 3 or not frame.size:
            raise ValueError("Invalid image frame")
        limit = max_people if max_people and max_people > 0 else self.config.max_people_per_frame
        wall_start = time.perf_counter()
        with self._lock:
            det_start = time.perf_counter()
            result = self.runtime.detector.predict(
                frame,
                device=self.device,
                verbose=False,
                conf=self.runtime.quality.min_person_confidence,
            )[0]
            detection_ms = (time.perf_counter() - det_start) * 1000

            people = []
            boxes = result.boxes
            points = result.keypoints
            if boxes is not None:
                xyxy = boxes.xyxy.cpu().numpy()[:limit]
                scores = boxes.conf.cpu().numpy()[:limit]
                keypoints = (
                    points.conf.cpu().numpy()[:limit]
                    if points is not None and points.conf is not None
                    else [np.empty(0)] * len(xyxy)
                )
                coords = points.xy.cpu().numpy()[:limit] if points is not None else []
                from runtime import quality_check

                for i, (box, score, confidence) in enumerate(zip(xyxy, scores, keypoints)):
                    item = {}
                    crop, reason = quality_check(
                        frame,
                        box,
                        confidence,
                        score,
                        self.runtime.quality,
                        xy=coords[i] if i < len(coords) else None,
                        debug=item,
                    )
                    item["quality"] = reason
                    if crop is not None:
                        item.update(self._classify_crop(crop))
                    else:
                        item["label"] = "insufficient_evidence"
                    expr = self._classify_expression(
                        frame,
                        coords[i] if i < len(coords) else None,
                        confidence if len(confidence) >= 5 else None,
                    )
                    if expr:
                        item.update(expr)
                    people.append(item)

        total_ms = (time.perf_counter() - wall_start) * 1000
        self.frames_processed += 1
        self.last_latency_ms = total_ms
        self.total_latency_ms += total_ms

        valid_people = [p for p in people if p["label"] in LABELS]
        rejected_count = len(people) - len(valid_people)
        counts = {label: sum(1 for p in valid_people if p["label"] == label) for label in LABELS}
        mean_probs = None
        if valid_people:
            mean_probs = {
                label: round(sum(p["probabilities"][label] for p in valid_people) / len(valid_people), 4)
                for label in LABELS
            }
        mean_confidence = (
            round(sum(p["confidence"] for p in valid_people) / len(valid_people), 4)
            if valid_people
            else None
        )
        inference_ms = round(sum(p.get("inference_ms", 0.0) for p in valid_people), 2)
        evidence_status = (
            "valid"
            if valid_people
            else "no_person"
            if not people
            else "insufficient_evidence"
        )
        avg_latency = self.total_latency_ms / self.frames_processed if self.frames_processed else 0.0
        visible_pts = [p["visible_points"] for p in people if isinstance(p.get("visible_points"), (int, float))]
        upright_shoulders = sum(1 for p in people if p.get("shoulders") == 2)
        expr_scores = [p["expression_score"] for p in people if isinstance(p.get("expression_score"), (int, float))]
        expr_labels = [p["expression"] for p in people if p.get("expression")]
        dominant_expr = max(set(expr_labels), key=expr_labels.count) if expr_labels else None
        body_indicators = {
            "avg_visible_keypoints": round(sum(visible_pts) / len(visible_pts), 2) if visible_pts else None,
            "upright_shoulders_visible_count": upright_shoulders,
            "pose_landmarks_available": bool(people),
            "mean_expression_score": round(sum(expr_scores) / len(expr_scores), 1) if expr_scores else None,
            "dominant_expression": dominant_expr,
        }
        return {
            "model_version": self.config.model_version,
            "device": self.device,
            "class_labels": list(self.config.class_labels),
            "people_detected": len(people),
            "valid_crops": len(valid_people),
            "rejected_crops": rejected_count,
            "counts": counts,
            "mean_probabilities": mean_probs,
            "mean_confidence": mean_confidence,
            "evidence_status": evidence_status,
            "body_indicators": body_indicators,
            "detection_ms": round(detection_ms, 2),
            "inference_ms": inference_ms,
            "total_ms": round(total_ms, 2),
            "fps": round(1000.0 / total_ms, 2) if total_ms > 0 else 0.0,
            "avg_fps": round(1000.0 / avg_latency, 2) if avg_latency > 0 else 0.0,
            "people": people,
        }

    def health(self) -> dict:
        avg_ms = self.total_latency_ms / self.frames_processed if self.frames_processed else 0.0
        return {
            "status": "ok",
            "model_loaded": True,
            "model_version": self.config.model_version,
            "device": self.device,
            "class_labels": list(self.config.class_labels),
            "classifier_init_ms": round(self.runtime.classifier_init_ms, 2),
            "detector_init_ms": round(self.runtime.detector_init_ms, 2),
            "frames_processed": self.frames_processed,
            "last_latency_ms": round(self.last_latency_ms, 2),
            "avg_latency_ms": round(avg_ms, 2),
            "uptime_seconds": round(time.time() - self.started_at, 1),
        }


def decode_image(payload: dict) -> np.ndarray:
    raw = payload.get("image")
    if not raw or not isinstance(raw, str):
        raise ValueError("Missing base64 'image' field")
    if "," in raw and raw.startswith("data:"):
        raw = raw.split(",", 1)[1]
    data = base64.b64decode(raw, validate=True)
    arr = np.frombuffer(data, dtype=np.uint8)
    frame = cv2.imdecode(arr, cv2.IMREAD_COLOR)
    if frame is None:
        raise ValueError("Unable to decode image bytes")
    return frame


def make_handler(engine: InferenceEngine):
    class Handler(BaseHTTPRequestHandler):
        def _send_json(self, code: int, body: dict):
            encoded = json.dumps(body).encode("utf-8")
            self.send_response(code)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(encoded)))
            self.end_headers()
            self.wfile.write(encoded)

        def do_GET(self):
            if self.path == "/health":
                self._send_json(200, engine.health())
                return
            self._send_json(404, {"detail": "Not found"})

        def do_POST(self):
            if self.path != "/infer":
                self._send_json(404, {"detail": "Not found"})
                return
            try:
                length = int(self.headers.get("Content-Length", "0"))
                if length <= 0 or length > 15 * 1024 * 1024:
                    self._send_json(400, {"detail": "Invalid request body size"})
                    return
                payload = json.loads(self.rfile.read(length).decode("utf-8"))
                frame = decode_image(payload)
                max_people = payload.get("max_people")
                result = engine.infer_frame(frame, max_people=max_people)
                self._send_json(200, result)
            except ValueError as exc:
                self._send_json(400, {"detail": str(exc)})
            except Exception as exc:
                self._send_json(500, {"detail": f"Inference failure: {exc}"})

        def log_message(self, format, *args):
            return

    return Handler


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--host", default=None)
    parser.add_argument("--port", type=int, default=None)
    parser.add_argument("--quality-config", default=None)
    args = parser.parse_args()

    config = InferenceConfig.from_env()
    host = args.host or config.host
    port = args.port or config.port
    quality = load_quality(args.quality_config) if args.quality_config else Quality()
    engine = InferenceEngine(config, quality=quality)
    server = ThreadingHTTPServer((host, port), make_handler(engine))
    print(
        f"MobileNetV2 engagement service listening on http://{host}:{port} "
        f"(version={config.model_version}, device={engine.device}, "
        f"init={engine.runtime.classifier_init_ms + engine.runtime.detector_init_ms:.1f}ms)",
        flush=True,
    )
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
