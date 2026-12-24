"""Central configuration for the standalone MobileNetV2 engagement inference service."""
import os
from dataclasses import dataclass
from pathlib import Path

from setup_weights import ROOT, WEIGHTS

DEFAULT_POSE_WEIGHTS = ROOT.parent / "weights" / "yolo11n-pose.pt"
MODEL_VERSION = "mobilenetv2-classroom-engagement-v1"
CLASS_LABELS = ("0_oriented", "1_diverted", "2_obscured")
CANONICAL_LABELS = ("oriented", "diverted", "obscured")
INPUT_SIZE = (224, 224)


@dataclass(frozen=True)
class InferenceConfig:
    weights_path: Path = WEIGHTS
    pose_weights_path: Path = DEFAULT_POSE_WEIGHTS
    model_version: str = MODEL_VERSION
    class_labels: tuple[str, ...] = CLASS_LABELS
    canonical_labels: tuple[str, ...] = CANONICAL_LABELS
    input_width: int = INPUT_SIZE[0]
    input_height: int = INPUT_SIZE[1]
    processing_interval_ms: int = 2000
    max_people_per_frame: int = 25
    device: str = "auto"
    threads: int = 1
    host: str = "127.0.0.1"
    port: int = 8001

    @classmethod
    def from_env(cls) -> "InferenceConfig":
        weights_env = os.getenv("ENGAGEMENT_WEIGHTS_PATH")
        pose_env = os.getenv("ENGAGEMENT_POSE_WEIGHTS_PATH")
        return cls(
            weights_path=Path(weights_env) if weights_env else WEIGHTS,
            pose_weights_path=Path(pose_env) if pose_env else DEFAULT_POSE_WEIGHTS,
            processing_interval_ms=max(250, int(os.getenv("ENGAGEMENT_INTERVAL_MS", "2000"))),
            max_people_per_frame=max(1, int(os.getenv("ENGAGEMENT_MAX_PEOPLE", "25"))),
            device=os.getenv("ENGAGEMENT_DEVICE", "auto").strip().lower() or "auto",
            threads=max(1, int(os.getenv("ENGAGEMENT_TORCH_THREADS", "1"))),
            host=os.getenv("ENGAGEMENT_SERVICE_HOST", "127.0.0.1"),
            port=int(os.getenv("ENGAGEMENT_SERVICE_PORT", "8001")),
        )

    def resolve_device(self) -> str:
        if self.device == "auto":
            try:
                import torch
                return "cuda" if torch.cuda.is_available() else "cpu"
            except Exception:
                return "cpu"
        return self.device
