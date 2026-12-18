"""In-memory matching. Caller supplies current consent and division membership."""
import os
import numpy as np
import cv2
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from fetch import WEIGHTS


def unit(v):
    v = np.asarray(v, dtype='<f4').flatten()
    norm = np.linalg.norm(v)
    if v.size != 128 or not np.isfinite(norm) or norm < 1e-6:
        raise ValueError('Invalid face vector')
    return v / norm


def match(vector, gallery, threshold=0.55, margin=0.08):
    scores = sorted(((float(unit(vector) @ ref), student)
                     for student, ref in gallery.items()), reverse=True)
    if not scores or scores[0][0] < threshold:
        return None
    if len(scores) > 1 and scores[0][0] - scores[1][0] < margin:
        return None
    return scores[0][1]


def context(student):
    return f'sface-2021dec:{student}'.encode()


def seal(key, student, vector):
    nonce = os.urandom(12)
    return nonce + AESGCM(key).encrypt(nonce, unit(vector).tobytes(), context(student))


def gallery_for(key, division, records):
    gallery = {}
    for student, group, consent, active, blob in records:
        if group == division and consent and active:
            raw = AESGCM(key).decrypt(blob[:12], blob[12:], context(student))
            gallery[student] = unit(np.frombuffer(raw, dtype='<f4'))
    return gallery


class Faces:
    def __init__(self):
        self.detector = cv2.FaceDetectorYN.create(str(WEIGHTS/'yunet.onnx'), '', (320, 320), 0.85)
        self.encoder = cv2.FaceRecognizerSF.create(str(WEIGHTS/'sface.onnx'), '')

    def detect(self, frame):
        self.detector.setInputSize(frame.shape[1::-1])
        rows = self.detector.detect(frame)[1]
        return [] if rows is None else rows

    def encode(self, frame, row):
        x, y, w, h = row[:4]
        if min(w, h) < 64 or min(x, y) < 0 or x+w > frame.shape[1] or y+h > frame.shape[0]:
            return None
        crop = self.encoder.alignCrop(frame, row)
        gray = cv2.cvtColor(crop, cv2.COLOR_BGR2GRAY)
        if not 35 < gray.mean() < 220 or cv2.Laplacian(gray, cv2.CV_64F).var() < 35:
            return None
        return unit(self.encoder.feature(crop))

    def enroll(self, frame, student, key, consent):
        if consent is not True:
            raise PermissionError('Consent required')
        rows = self.detect(frame)
        vector = self.encode(frame, rows[0]) if len(rows) == 1 else None
        if vector is None:
            raise ValueError('Retry with one clear, well-lit face')
        return seal(key, student, vector)
