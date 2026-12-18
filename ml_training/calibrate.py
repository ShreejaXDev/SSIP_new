"""Select recognition settings on validation probes and evaluate once on test."""
import argparse
import json
from pathlib import Path
from evaluate_faces import load_samples, metrics


def calibrate(gallery, validation, test, max_fpr):
    if not 0 <= max_fpr <= 1 or len(gallery) < 2:
        raise ValueError('Need two enrolled people and a false positive limit in [0,1]')
    if {p for p, _ in validation} & {p for p, _ in test}:
        raise ValueError('Validation and test people must be disjoint')
    for probes in (validation, test):
        usable = {p in gallery for p, vector in probes if vector is not None}
        if usable != {True, False}:
            raise ValueError('Each split needs usable known and unknown probes')
    choices = []
    for cutoff in range(30, 91, 5):
        for gap in (0.04, 0.08, 0.12, 0.16):
            settings = dict(threshold=cutoff / 100, margin=gap)
            scores = metrics(gallery, validation, **settings)
            if scores['false_positive'] <= max_fpr and not scores['wrong_id'] and scores['correct_id']:
                choices.append((scores['correct_id'], -scores['false_positive'], cutoff, gap, settings, scores))
    if not choices:
        raise ValueError('No viable settings meet the validation limits')
    *_, settings, scores = max(choices)
    return dict(settings=settings, validation=scores, test=metrics(gallery, test, **settings))


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('manifest', type=Path)
    parser.add_argument('--max-fpr', type=float, required=True)
    args = parser.parse_args()
    refs, splits = load_samples(args.manifest, ('validation', 'test'))
    print(json.dumps(calibrate(refs, splits['validation'], splits['test'], args.max_fpr), indent=2))
