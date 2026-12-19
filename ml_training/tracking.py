"""Score dense, consented classroom annotations without identifying faces."""
import argparse
import csv
import json
from pathlib import Path

import cv2
import numpy as np
from scipy.optimize import linear_sum_assignment


def iou(a, b):
    w, h = np.maximum(0, np.minimum(a[2:], b[2:]) - np.maximum(a[:2], b[:2]))
    intersection = w*h
    return intersection / (np.prod(np.subtract(a[2:], a[:2])) +
                           np.prod(np.subtract(b[2:], b[:2])) - intersection)


class Scores:
    def __init__(self):
        self.previous = {}
        self.matches = self.extra = self.misses = self.switches = self.frames = 0

    def update(self, annotations, boxes):
        self.frames += 1
        matches = {}
        if annotations and boxes:
            overlaps = np.array([[iou(a,b) for b in boxes.values()] for a in annotations.values()])
            # Prioritize the number of valid pairs before total overlap.
            weights = np.where(overlaps >= .5, overlaps + min(overlaps.shape), 0)
            rows, cols = linear_sum_assignment(weights, maximize=True)
            people, tracks = list(annotations), list(boxes)
            for r, c in zip(rows, cols):
                if weights[r,c]:
                    person, track = people[r], tracks[c]
                    self.switches += int(self.previous.get(person, track) != track)
                    matches[person] = track
        self.previous.update(matches)
        self.matches += len(matches)
        self.extra += len(boxes) - len(matches)
        self.misses += len(annotations) - len(matches)
        return matches

    def report(self):
        detected = self.matches + self.extra
        actual = self.matches + self.misses
        return dict(frames=self.frames, matched=self.matches, missed=self.misses,
                    extra=self.extra, switches=self.switches,
                    precision=self.matches/detected if detected else None,
                    recall=self.matches/actual if actual else None)


def read_boxes(path):
    frames = {}
    with path.open(newline='', encoding='utf-8-sig') as source:
        for row in csv.DictReader(source):
            number = int(row['frame'])
            person = row['person'].strip()
            people = frames.setdefault(number, {})
            if person in people or number < 0:
                raise ValueError('Invalid or duplicate person or frame')
            if person == '-':
                if any(row[k].strip() for k in ('left', 'top', 'right', 'bottom')):
                    raise ValueError('Empty frame coordinates must be blank')
                people[person] = None
                continue
            if not person:
                raise ValueError('Missing person pseudonym')
            box = [float(row[k]) for k in ('left', 'top', 'right', 'bottom')]
            if not np.isfinite(box).all() or min(box) < 0 or box[2] <= box[0] or box[3] <= box[1]:
                raise ValueError('Invalid bounding box')
            people[person] = box
    if not frames or set(frames) != set(range(len(frames))):
        raise ValueError('Annotate every frame from zero')
    for people in frames.values():
        if '-' in people and len(people) != 1:
            raise ValueError('Empty frame also has people')
        people.pop('-', None)
    return frames


def evaluate(video, annotations, device):
    from pipeline import WEIGHTS, YOLO
    frames = read_boxes(annotations)
    tracker = YOLO(str(WEIGHTS/'yolo11n-pose.pt'))
    scores = Scores()
    capture = cv2.VideoCapture(str(video))
    try:
        for number in range(len(frames)):
            ok, frame = capture.read()
            if not ok:
                raise ValueError('Video ended before annotations')
            result = tracker.track(frame, persist=True, device=device, imgsz=416,
                                   tracker='bytetrack.yaml', verbose=False, conf=.3)[0]
            boxes = result.boxes
            tracked = dict(zip(boxes.id.int().tolist(), boxes.xyxy.tolist())) if boxes.is_track else {}
            scores.update(frames[number], tracked)
        if capture.read()[0]:
            raise ValueError('Video has unannotated frames')
        return scores.report()
    finally:
        capture.release()


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('video', type=Path)
    parser.add_argument('annotations', type=Path)
    parser.add_argument('--device', default='cpu')
    parser.add_argument('--consented', action='store_true', required=True)
    args = parser.parse_args()
    print(json.dumps(evaluate(args.video, args.annotations, args.device), indent=2))
