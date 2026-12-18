"""Create one Pipeline per lecture. All track state is local to that lecture."""
import os
from collections import defaultdict, deque
import cv2
import numpy as np
from fetch import WEIGHTS, ROOT
from faces import Faces, match
from engagement import predict

(ROOT/'private').mkdir(exist_ok=True)
os.environ['YOLO_CONFIG_DIR'] = str(ROOT/'private')
os.environ['YOLO_AUTOINSTALL'] = 'false'
from ultralytics import YOLO
import mediapipe as mp


def indicators(matrix, pose):
    shoulders = pose[[5, 6]]
    width = np.linalg.norm(shoulders[0, :2] - shoulders[1, :2])
    hands = pose[[9, 10]]
    visible = hands[hands[:, 2] >= .6]
    if width < 15 or shoulders[:, 2].min() < .6:
        return None
    rotation = np.asarray(matrix)[:3, :3]
    pitch, yaw, _ = cv2.RQDecomp3x3(rotation)[0]
    lean = (shoulders[0, 1] - shoulders[1, 1]) / width
    height = (shoulders[:, 1].mean() - visible[:, 1].min()) / width if len(visible) else None
    return [yaw, pitch, float(lean), float(height) if height is not None else None]


class Attendance:
    def __init__(self):
        self.seen = set()
        self.last = {}

    def confirm(self, track, student, seconds):
        previous, when = self.last.get(track, (None, -10))
        self.last[track] = student, seconds
        if student is None or previous != student or not 0 < seconds - when <= 2:
            return None
        fresh = student not in self.seen
        self.seen.add(student)
        return student, fresh


class Pipeline:
    def __init__(self, device='cpu', model=None, size=416, threshold=.55, margin=.08):
        if not 0 < threshold <= 1 or not 0 < margin <= 1:
            raise ValueError('Invalid recognition settings')
        self.threshold, self.margin = threshold, margin
        self.device, self.model, self.size = device, model, size
        self.pose = YOLO(str(WEIGHTS/'yolo11n-pose.pt'))
        self.faces = Faces()
        vision = mp.tasks.vision
        self.landmarks = vision.FaceLandmarker.create_from_options(
            vision.FaceLandmarkerOptions(
                base_options=mp.tasks.BaseOptions(model_asset_buffer=(WEIGHTS/'face.task').read_bytes()),
                output_facial_transformation_matrixes=True))
        self.attendance = Attendance()
        self.windows = defaultdict(deque)
        self.last_time = -1

    def process(self, frame, seconds, gallery, phase, *, annotated=False):
        if annotated and (gallery or phase != 'engagement'):
            raise ValueError('Annotated video requires an empty gallery and engagement phase')
        if seconds <= self.last_time or phase not in ('attendance', 'engagement'):
            raise ValueError('Expected increasing lecture time and a valid phase')
        self.last_time = seconds
        result = self.pose.track(frame, persist=True, device=self.device, imgsz=self.size,
                                 tracker='bytetrack.yaml', verbose=False, conf=.3)[0]
        rows = self.faces.detect(frame)
        vectors = [None if annotated else self.faces.encode(frame, row) for row in rows]
        out = dict(people=len(result.boxes), faces=len(rows), encoded=sum(v is not None for v in vectors),
                   tracks=0, landmarks=0, present=[], observations=[])
        if not result.boxes.is_track:
            return out
        boxes = result.boxes.xyxy.cpu().numpy()
        tracks = result.boxes.id.int().tolist()
        if annotated:
            out['boxes'] = dict(zip(tracks, boxes.tolist()))
        out['tracks'] = len(tracks)
        poses = result.keypoints.data.cpu().numpy()
        links = defaultdict(list)
        for i, (x, y, w, h, *_) in enumerate(rows):
            cx, cy = x+w/2, y+h/2
            candidates = [j for j, (a,b,c,d) in enumerate(boxes)
                          if a < cx < c and b < cy < b + (d-b)*.55]
            if len(candidates) == 1:
                links[candidates[0]].append(i)
        for j, track in enumerate(tracks):
            if len(links[j]) != 1:
                self.attendance.confirm(track, None, seconds)
                continue
            i = links[j][0]
            student = match(vectors[i], gallery, self.threshold, self.margin) if vectors[i] is not None else None
            confirmed = self.attendance.confirm(track, student, seconds)
            if phase == 'attendance':
                if confirmed and confirmed[1]:
                    out['present'].append(student)
                continue
            x,y,w,h = rows[i][:4].astype(int)
            crop = frame[max(0,y-h//3):y+h+h//3, max(0,x-w//3):x+w+w//3]
            if not crop.size:
                continue
            image = mp.Image(image_format=mp.ImageFormat.SRGB, data=cv2.cvtColor(crop, cv2.COLOR_BGR2RGB))
            matrices = self.landmarks.detect(image).facial_transformation_matrixes
            if not matrices:
                continue
            out['landmarks'] += 1
            values = indicators(matrices[0], poses[j])
            if values is None:
                continue
            owner = student if confirmed else None
            window = self.windows[track, owner]
            while window and seconds - window[0][0] > 15:
                window.popleft()
            quality = float(min(rows[i][-1], poses[j][5,2], poses[j][6,2]))
            window.append([seconds, quality, *values])
            label, confidence = predict(self.model, window)
            out['observations'].append(dict(seconds=seconds, student=owner, track=track,
                                            quality=quality, features=values,
                                            category=label, confidence=confidence))
        return out

    def close(self):
        self.landmarks.close()
        self.windows.clear()
        self.attendance = Attendance()
