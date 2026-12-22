import numpy as np
import pytest
from fastapi import HTTPException

from app.services.face_recognition import FaceEngine, unit_vector


def test_missing_face_models_report_unavailable(tmp_path):
    engine = FaceEngine(weights_dir=tmp_path)
    with pytest.raises(HTTPException) as error:
        engine.detect_faces(np.zeros((320, 320, 3), dtype=np.uint8))
    assert error.value.status_code == 503
    assert "yunet.onnx" in error.value.detail
    assert "sface.onnx" in error.value.detail


@pytest.mark.parametrize("vector", [np.zeros(128), np.ones(127), np.full(128, np.nan)])
def test_invalid_embedding_is_rejected(vector):
    with pytest.raises(ValueError, match="Invalid 128-d"):
        unit_vector(vector)
