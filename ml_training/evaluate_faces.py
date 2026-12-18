"""Evaluate consented single-person stills. No embeddings or identifiers are written."""
import argparse
import csv
from pathlib import Path
from hashlib import sha256
import cv2
from faces import Faces, match


def load_samples(path, splits):
    faces = Faces()
    gallery, probes, seen = {}, {s: [] for s in splits}, set()
    with path.open(newline='', encoding='utf-8-sig') as source:
        for row in csv.DictReader(source):
            if row['consent'] != 'yes':
                continue
            image = path.parent / row['file']
            digest = sha256(image.read_bytes()).digest()
            if digest in seen:
                raise ValueError('Repeated image')
            seen.add(digest)
            frame = cv2.imread(str(image))
            if frame is None:
                raise ValueError('Unreadable sample')
            detections = faces.detect(frame)
            vector = faces.encode(frame, detections[0]) if len(detections) == 1 else None
            person = row['person']
            if not person:
                raise ValueError('Missing pseudonym')
            if row['split'] == 'enroll':
                if person in gallery or vector is None:
                    raise ValueError('Need one clear reference per enrolled person')
                gallery[person] = vector
            elif row['split'] in probes:
                probes[row['split']].append((person, vector))
            else:
                raise ValueError('Invalid split')
    if not gallery or not all(probes.values()):
        raise ValueError('Need both reference and probe images')
    return gallery, probes


def evaluate(path):
    gallery, splits = load_samples(path, ('probe',))
    return metrics(gallery, splits['probe'])


def metrics(gallery, probes, **settings):
    known = correct = false_accept = missed = rejected = wrong_id = 0
    for person, vector in probes:
        result = match(vector, gallery, **settings) if vector is not None else None
        rejected += vector is None
        if person in gallery:
            known += 1
            missed += result is None
            wrong_id += result is not None and result != person
            correct += result == person
        else:
            false_accept += result is not None
            correct += result is None
    unknown = len(probes) - known
    return dict(known=known, unknown=unknown, unusable=rejected, wrong_id=wrong_id,
                correct_id=known-missed-wrong_id, false_accepts=false_accept,
                accuracy=correct/len(probes), false_positive=false_accept/unknown if unknown else None,
                false_negative=missed/known if known else None)


if __name__ == '__main__':
    p = argparse.ArgumentParser()
    p.add_argument('manifest', type=Path)
    print(evaluate(p.parse_args().manifest))
