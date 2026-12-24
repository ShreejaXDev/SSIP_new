"""Tests for the MobileNetV2 engagement inference config and engine."""
import numpy as np

from config import InferenceConfig
from runtime import LABELS
from server import InferenceEngine


def test_engine_initializes_once_and_handles_empty_frame():
    config = InferenceConfig.from_env()
    engine = InferenceEngine(config)
    assert engine.runtime.classifier_init_ms >= 0
    assert engine.runtime.detector_init_ms >= 0

    blank = np.zeros((480, 640, 3), dtype=np.uint8)
    first = engine.infer_frame(blank)
    second = engine.infer_frame(blank)
    assert first["evidence_status"] == "no_person"
    assert first["people_detected"] == 0
    assert first["valid_crops"] == 0
    assert first["rejected_crops"] == 0
    assert first["model_version"] == config.model_version
    assert second["model_version"] == config.model_version
    assert engine.frames_processed == 2


def test_classifier_outputs_three_class_probabilities():
    config = InferenceConfig.from_env()
    engine = InferenceEngine(config)
    crop = np.full((224, 224, 3), 128, dtype=np.uint8)
    result = engine._classify_crop(crop)
    assert result["label"] in LABELS
    probs = result["probabilities"]
    assert set(probs.keys()) == set(LABELS)
    assert abs(sum(probs.values()) - 1.0) < 1e-4
    assert 0.0 <= result["confidence"] <= 1.0
