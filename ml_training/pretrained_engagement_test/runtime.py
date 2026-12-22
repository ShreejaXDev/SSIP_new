"""Anonymous person-crop quality and MobileNetV2 inference for local testing."""
import hashlib
import json
import os
import time
from dataclasses import dataclass
from pathlib import Path

import cv2
import numpy as np

from setup_weights import ROOT, WEIGHTS, verify

LABELS = ("oriented", "diverted", "obscured")
POSE = ROOT.parent / "weights" / "yolo11n-pose.pt"
POSE_SHA256 = "869e83fcdffdc7371fa4e34cd8e51c838cc729571d1635e5141e3075e9319dc0"


@dataclass
class Quality:
    min_width: int = 64
    min_height: int = 96
    min_blur_variance: float = 45.0
    min_person_confidence: float = 0.45
    min_keypoint_confidence: float = 0.5
    min_visible_fraction: float = 0.45
    min_visible_torso: int = 2
    edge_margin: int = 2
    allow_upper_body: bool = True

    def validate(self):
        if (not isinstance(self.allow_upper_body, bool) or not np.isfinite(self.min_blur_variance) or self.min_width < 1 or self.min_height < 1 or self.min_blur_variance < 0
                or not 0 <= self.min_person_confidence <= 1
                or not 0 <= self.min_keypoint_confidence <= 1
                or not 0 <= self.min_visible_fraction <= 1
                or not 0 <= self.min_visible_torso <= 4 or self.edge_margin < 0):
            raise ValueError("Invalid quality thresholds")


def crop_geometry(frame, box):
    """YOLO supplies absolute floating-point xyxy in the original image."""
    h, w = frame.shape[:2]
    raw = np.asarray(box, dtype=float)
    if raw.shape != (4,) or not np.isfinite(raw).all():
        return None
    left, top, right, bottom = raw
    if left >= right or top >= bottom:
        return None
    limits = np.array([w, h, w, h])
    clipped = np.clip(raw, 0, limits)
    x1, y1 = np.floor(clipped[:2]).astype(int).tolist()
    x2, y2 = np.ceil(clipped[2:]).astype(int).tolist()
    return {"original_box": raw.tolist(), "box": [x1, y1, x2, y2],
            "width": x2 - x1, "height": y2 - y1,
            "overflow_px": float(np.max(np.abs(raw - clipped)))}


def quality_check(frame, box, keypoint_conf, person_conf, config, *, xy=None, debug=None):
    """Conservative heuristics. These checks do not establish identity or attention."""
    if frame is None or frame.ndim != 3 or frame.shape[2] != 3 or not frame.size:
        return None, "invalid_image"
    geometry = crop_geometry(frame, box)
    if debug is not None:
        debug.update(geometry or {"original_box": None, "box": None, "width": 0, "height": 0})
    if geometry is None or not np.isfinite(person_conf):
        return None, "invalid_crop"
    if person_conf < config.min_person_confidence:
        return None, "weak_person_detection"
    h, w = frame.shape[:2]
    x1, y1, x2, y2 = geometry["box"]
    if x2 <= x1 or y2 <= y1:
        return None, "invalid_crop"
    if x2 - x1 < config.min_width or y2 - y1 < config.min_height:
        return None, "small_crop"
    if geometry["overflow_px"] > config.edge_margin:
        return None, "clipped_crop"
    points = np.asarray(keypoint_conf, dtype=float)
    if points.shape != (17,) or not np.isfinite(points).all():
        return None, "missing_keypoints"
    visible = points >= config.min_keypoint_confidence
    margin = config.edge_margin
    upper_body = False
    if debug is not None:
        debug.update(visible_points=int(visible.sum()), visibility_scope="full", required_points=int(np.ceil(17 * config.min_visible_fraction)))
    if min(x1, y1, w - x2, h - y2) <= margin:
        # Seated people often extend to the bottom of a webcam frame.
        # Require independent evidence that the head and shoulders are in view.
        coords = np.asarray(xy, dtype=float)
        if coords.shape != (17, 2):
            return None, "clipped_crop"
        inside = (visible & (coords[:, 0] > max(margin, x1)) & (coords[:, 0] < min(w-margin, x2))
                  & (coords[:, 1] > max(margin, y1)) & (coords[:, 1] < min(h-margin, y2)))
        if debug is not None:
            debug.update(head_points=int(inside[:5].sum()), shoulders=int(inside[5:7].sum()))
        if inside[:5].sum() < 2 or not inside[5:7].all():
            return None, "edge_visibility"
        # Only the lower body may be outside the camera. Require a clear
        # head above two separated shoulders before using the upper-body set.
        upper_body = (config.allow_upper_body and h-y2 <= margin and min(x1, y1, w-x2) > margin
                      and inside[:5].sum() >= 4 and not visible[11:].any()
                      and abs(coords[5, 0] - coords[6, 0]) >= .20 * (x2-x1)
                      and np.median(coords[:5, 1][inside[:5]]) < min(coords[5:7, 1]))
        if upper_body and debug is not None:
            debug.update(visibility_scope="upper", visible_points=int(inside[:11].sum()),
                         required_points=max(6, int(np.ceil(11 * config.min_visible_fraction))))
    fraction = inside[:11].mean() if upper_body else visible.mean()
    if fraction < config.min_visible_fraction or visible[[5, 6, 11, 12]].sum() < config.min_visible_torso:
        return None, "possible_occlusion"
    crop = frame[y1:y2, x1:x2]
    variance = float(cv2.Laplacian(cv2.cvtColor(crop, cv2.COLOR_BGR2GRAY), cv2.CV_64F).var())
    if debug is not None:
        debug["sharpness"] = round(variance, 1)
    if variance < config.min_blur_variance:
        return None, "blurred_or_flat"
    return crop, "accepted"


class Runtime:
    def __init__(self, quality=None, threads=1, weights=WEIGHTS):
        import torch
        from torchvision import models, transforms

        self.quality = quality or Quality()
        self.quality.validate()
        if threads < 1:
            raise ValueError("threads must be positive")
        verify(Path(weights))
        if not POSE.is_file() or hashlib.sha256(POSE.read_bytes()).hexdigest() != POSE_SHA256:
            raise ValueError("Local person detector missing or checksum mismatch")
        torch.set_num_threads(threads)
        start = time.perf_counter()
        self.torch = torch
        self.model = models.mobilenet_v2(weights=None)
        self.model.classifier[1] = torch.nn.Linear(1280, 3)
        self.model.load_state_dict(torch.load(weights, map_location="cpu", weights_only=True), strict=True)
        self.model.eval()
        self.classifier_init_ms = (time.perf_counter() - start) * 1000
        self.transform = transforms.Compose([
            transforms.ToPILImage(), transforms.Resize((224, 224)), transforms.ToTensor(),
            transforms.Normalize([0.485, 0.456, 0.406], [0.229, 0.224, 0.225]),
        ])
        # Keep library settings inside the ignored test directory.
        config_dir = ROOT / "cache" / "ultralytics"
        config_dir.mkdir(parents=True, exist_ok=True)
        os.environ["YOLO_CONFIG_DIR"] = str(config_dir)
        os.environ["YOLO_AUTOINSTALL"] = "false"
        os.environ["YOLO_OFFLINE"] = "true"
        from ultralytics import YOLO
        start = time.perf_counter()
        self.detector = YOLO(str(POSE))
        self.detector_init_ms = (time.perf_counter() - start) * 1000

    def classify(self, bgr):
        rgb = cv2.cvtColor(bgr, cv2.COLOR_BGR2RGB)
        tensor = self.transform(rgb).unsqueeze(0)
        start = time.perf_counter()
        with self.torch.inference_mode():
            probabilities = self.model(tensor).softmax(dim=1)[0].tolist()
        elapsed = (time.perf_counter() - start) * 1000
        index = int(np.argmax(probabilities))
        return {"label": LABELS[index], "confidence": probabilities[index],
                "probabilities": dict(zip(LABELS, probabilities)), "inference_ms": elapsed}

    def process(self, frame):
        if frame is None or frame.ndim != 3 or frame.shape[2] != 3 or not frame.size:
            return {"people": [], "quality": "invalid_image", "total_ms": 0, "detection_ms": 0}
        start = time.perf_counter()
        result = self.detector.predict(frame, device="cpu", verbose=False, conf=self.quality.min_person_confidence)[0]
        detection_ms = (time.perf_counter() - start) * 1000
        people = []
        boxes = result.boxes
        points = result.keypoints
        if boxes is not None:
            xyxy = boxes.xyxy.cpu().numpy()
            scores = boxes.conf.cpu().numpy()
            keypoints = (points.conf.cpu().numpy() if points is not None and points.conf is not None
                         else [np.empty(0)] * len(xyxy))
            coords = points.xy.cpu().numpy() if points is not None else []
            for i, (box, score, confidence) in enumerate(zip(xyxy, scores, keypoints)):
                item = {}
                crop, reason = quality_check(frame, box, confidence, score, self.quality,
                                             xy=coords[i] if i < len(coords) else None, debug=item)
                item["quality"] = reason
                if crop is not None:
                    item.update(self.classify(crop))
                else:
                    item["label"] = "insufficient_evidence"
                people.append(item)
        return {"people": people, "quality": "people_detected" if people else "no_person",
                "detection_ms": detection_ms, "total_ms": (time.perf_counter() - start) * 1000}


def load_quality(path):
    if not path:
        return Quality()
    with Path(path).open(encoding="utf8") as source:
        config = Quality(**json.load(source))
    config.validate()
    return config
