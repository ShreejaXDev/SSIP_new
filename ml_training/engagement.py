"""Train on independently annotated time windows grouped by disjoint cohorts."""
import argparse
import csv
import json
from pathlib import Path
import numpy as np
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import classification_report, confusion_matrix
from sklearn.preprocessing import StandardScaler

LABELS = ['low', 'moderate', 'high']
FIELDS = ['yaw', 'pitch', 'lean', 'wrist_height']


def features(samples):
    # Each row is seconds, observation quality and four visual measurements.
    # Wrist height is optional in seated laptop views. Keep it for observation only.
    if len(samples) < 8:
        return None
    a = np.asarray(samples, dtype=float)[:, :5]
    a = a[np.isfinite(a).all(axis=1) & (a[:, 1] >= .6)]
    if len(a) < 8 or np.ptp(a[:, 0]) < 5:
        return None
    dt = np.diff(a[:, 0])
    if min(dt) <= 0 or max(dt) > 2:
        return None
    x = a[:, 2:]
    return np.r_[x.mean(0), x.std(0), np.abs(np.diff(x, axis=0) / dt[:, None]).mean(0)]


def predict(model, samples, threshold=.75):
    x = features(samples)
    if x is None or model is None:
        return 'insufficient_evidence', None
    z = (x - model['mean']) / model['scale']
    scores = np.asarray(model['coef']) @ z + model['intercept']
    p = np.exp(scores - scores.max())
    p /= p.sum()
    return (model['classes'][p.argmax()] if p.max() >= threshold else 'insufficient_evidence',
            float(p.max()))


def train(path, output):
    groups, windows = {}, {}
    with path.open(newline='', encoding='utf-8-sig') as source:
        for r in csv.DictReader(source):
            split, label = r['split'], r['label']
            if label not in LABELS or split not in ('train', 'validation', 'test'):
                raise ValueError('Invalid label or split')
            for field in ('student', 'session'):
                key = field, r[field]
                if not r[field] or groups.setdefault(key, split) != split:
                    raise ValueError('Missing or overlapping identities or sessions')
            key = r['student'], r['session'], r['window']
            rows, target = windows.setdefault(key, ([], label))
            if target != label:
                raise ValueError('Inconsistent labels')
            if r.get('status') == 'missing':
                continue
            rows.append([float(r[k]) for k in ['seconds', 'quality', *FIELDS[:3]]])
    sets = {s: [] for s in ('train', 'validation', 'test')}
    for (student, _, _), (rows, label) in windows.items():
        sets[groups['student', student]].append((sorted(rows), label))
    valid = [(features(rows), y) for rows, y in sets['train'] if features(rows) is not None]
    if set(y for _, y in valid) != set(LABELS):
        raise ValueError('Need all three classes with sufficient training evidence')
    X, y = zip(*valid)
    scaler = StandardScaler().fit(X)
    clf = LogisticRegression(class_weight='balanced', max_iter=2000).fit(scaler.transform(X), y)
    model = dict(mean=scaler.mean_.tolist(), scale=scaler.scale_.tolist(),
                 coef=clf.coef_.tolist(), intercept=clf.intercept_.tolist(),
                 classes=clf.classes_.tolist())
    reports = {}
    for split in ('validation', 'test'):
        if not sets[split]:
            raise ValueError('Missing evaluation split')
        truth = [y for _, y in sets[split]]
        preds = [predict(model, rows)[0] for rows, _ in sets[split]]
        covered = [i for i, label in enumerate(preds) if label in LABELS]
        reports[split] = {
            'windows': len(truth), 'coverage': len(covered)/len(truth),
            'accuracy': float(np.mean(np.equal(truth, preds))),
            'accuracy_when_scored': (sum(truth[i] == preds[i] for i in covered)/len(covered)
                                     if covered else None),
            'metrics': classification_report(truth, preds, labels=LABELS, zero_division=0, output_dict=True),
            'order': LABELS + ['insufficient_evidence'],
            'confusion': confusion_matrix(truth, preds, labels=LABELS + ['insufficient_evidence']).tolist(),
        }
        print(split, 'accuracy', reports[split]['accuracy'], 'coverage', reports[split]['coverage'])
        print(classification_report(truth, preds, labels=LABELS, zero_division=0))
        print(confusion_matrix(truth, preds, labels=LABELS + ['insufficient_evidence']))
    output.write_text(json.dumps(model))
    output.with_suffix('.metrics.json').write_text(json.dumps(reports, indent=2))


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('csv', type=Path)
    parser.add_argument('output', type=Path)
    args = parser.parse_args()
    train(args.csv, args.output)
