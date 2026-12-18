"""Extract labeled windows from consented, constant-rate classroom recordings."""
import argparse
import csv
import hashlib
import math
from collections import Counter, defaultdict
from pathlib import Path

import cv2

from engagement import LABELS, features
from tracking import iou, read_boxes

HEADERS = {
    'clips.csv': 'session,split,video,boxes,consent',
    'labels.csv': 'session,student,window,label',
    'boxes.csv': 'frame,person,left,top,right,bottom',
}
OUTPUT = 'student,session,window,split,label,seconds,quality,yaw,pitch,lean,status'.split(',')


def template(folder):
    folder.mkdir(parents=True, exist_ok=True)
    for name, header in HEADERS.items():
        if not (folder/name).exists():
            (folder/name).write_text(header + '\n', encoding='utf8')


def records(path, header):
    with path.open(newline='', encoding='utf-8-sig') as source:
        reader = csv.DictReader(source)
        if reader.fieldnames != header.split(','):
            raise ValueError(f'Expected {header}')
        for row in reader:
            if None in row or not all(v and v.strip() for v in row.values()):
                raise ValueError(f'Invalid row {reader.line_num} in {path.name}')
            yield {k: v.strip() for k, v in row.items()}


def manifest(folder):
    clips, labels, students, hashes = {}, defaultdict(dict), {}, set()
    for row in records(folder/'clips.csv', HEADERS['clips.csv']):
        session = row['session']
        if row['consent'] != 'yes':
            raise ValueError('Only fully consented recordings can be processed')
        if session in clips or row['split'] not in ('train', 'validation', 'test'):
            raise ValueError('Duplicate session or invalid split')
        video, boxes = (folder/row[k] for k in ('video', 'boxes'))
        if not video.is_file() or not boxes.is_file():
            raise ValueError('Missing local video or annotation file')
        clips[session] = row['split'], video, boxes
    for row in records(folder/'labels.csv', HEADERS['labels.csv']):
        session, person, label = row['session'], row['student'], row['label']
        window = int(row['window'])
        if session not in clips or person == '-' or window < 0 or label not in LABELS:
            raise ValueError('Invalid session, student, window or label')
        split = clips[session][0]
        if students.setdefault(person, split) != split:
            raise ValueError('Student appears in more than one split')
        if (person, window) in labels[session]:
            raise ValueError('Duplicate label')
        labels[session][person, window] = label
    if not clips or set(clips) != set(labels):
        raise ValueError('Each video needs labels')
    for _, video, _ in clips.values():
        with video.open('rb') as source:
            digest = hashlib.file_digest(source, 'sha256').digest()
        if digest in hashes:
            raise ValueError('Repeated video')
        hashes.add(digest)
    return clips, labels


def associate(people, result):
    # Drop ambiguous overlaps in either direction instead of guessing ownership.
    links = [(person, track) for person, box in people.items()
             for track, predicted in result.get('boxes', {}).items() if iou(box, predicted) >= .5]
    by_person = Counter(p for p, _ in links)
    by_track = Counter(t for _, t in links)
    owners = {t: p for p, t in links if by_person[p] == by_track[t] == 1}
    for observation in result['observations']:
        if observation['track'] in owners:
            yield owners[observation['track']], observation


def extract(video, annotations, labels, device, hz):
    from pipeline import Pipeline
    frames = read_boxes(annotations)
    samples = defaultdict(list)
    capture = cv2.VideoCapture(str(video))
    pipeline = None
    try:
        fps = capture.get(cv2.CAP_PROP_FPS)
        if not math.isfinite(fps) or fps <= 0:
            raise ValueError('Cannot read video frame rate')
        if any(window*15 >= len(frames)/fps for _, window in labels):
            raise ValueError('Label starts after end of video')
        people = {p for frame in frames.values() for p in frame}
        if any(p not in people for p, _ in labels):
            raise ValueError('Labeled student missing from annotations')
        pipeline = Pipeline(device)
        next_sample = 0
        for index in range(len(frames)):
            ok, frame = capture.read()
            if not ok:
                raise ValueError('Video ended before annotations')
            if any(b[2] > frame.shape[1] or b[3] > frame.shape[0] for b in frames[index].values()):
                raise ValueError('Annotation extends outside frame')
            seconds = index/fps
            if seconds < next_sample:
                continue
            next_sample = (math.floor(seconds*hz)+1)/hz
            result = pipeline.process(frame, seconds, {}, 'engagement', annotated=True)
            for person, obs in associate(frames[index], result):
                key = person, int(seconds//15)
                if key in labels:
                    samples[key].append([seconds, obs['quality'], *obs['features'][:3]])
        if capture.read()[0]:
            raise ValueError('Video has unannotated frames')
    finally:
        capture.release()
        if pipeline is not None:
            pipeline.close()
    return samples


def prepare(folder, device='cpu', hz=5):
    if not math.isfinite(hz) or hz <= 0:
        raise ValueError('Expected positive sampling rate')
    clips, labels = manifest(folder)
    counts = Counter()
    destination = folder/'windows.csv'
    if destination.exists():
        raise FileExistsError('Move the previous windows.csv before extracting again')
    rows = []
    for session, (split, video, boxes) in clips.items():
        samples = extract(video, boxes, labels[session], device, hz)
        for key, label in labels[session].items():
            person, window = key
            values = samples.get(key, [])
            counts['usable' if features(values) is not None else 'insufficient'] += 1
            for sample in values or [['']*5]:
                rows.append([person, session, window, split, label, *sample,
                             'observed' if values else 'missing'])
    with destination.open('x', newline='', encoding='utf8') as output:
        writer = csv.writer(output)
        writer.writerow(OUTPUT)
        writer.writerows(rows)
    return dict(counts)


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('folder', type=Path)
    parser.add_argument('--init', action='store_true')
    parser.add_argument('--device', default='cpu')
    parser.add_argument('--hz', type=float, default=5)
    args = parser.parse_args()
    if args.init:
        template(args.folder)
    else:
        print(prepare(args.folder, args.device, args.hz))
