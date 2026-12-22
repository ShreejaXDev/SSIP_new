"""Evaluate independently labeled, single-person authorized images."""
import argparse
import csv
import json
from pathlib import Path

import cv2

from runtime import LABELS, Runtime, load_quality


def metrics(pairs):
    columns = (*LABELS, "insufficient_evidence")
    matrix = [[0 for _ in columns] for _ in LABELS]
    for truth, prediction in pairs:
        if truth not in LABELS or prediction not in columns:
            raise ValueError("Unknown label")
        matrix[LABELS.index(truth)][columns.index(prediction)] += 1
    total = len(pairs)
    accepted = sum(sum(row[:3]) for row in matrix)
    correct = sum(matrix[i][i] for i in range(3))
    per_class = {}
    for i, label in enumerate(LABELS):
        tp = matrix[i][i]
        predicted = sum(row[i] for row in matrix)
        actual = sum(matrix[i])
        precision = tp / predicted if predicted else None
        recall = tp / actual if actual else None
        f1 = 2 * tp / (predicted + actual) if predicted + actual else None
        per_class[label] = {"support": actual, "precision": precision, "recall": recall, "f1": f1}
    return {"samples": total, "accepted": accepted, "coverage": accepted / total if total else None,
            "accuracy_all": correct / total if total else None,
            "accuracy_accepted": correct / accepted if accepted else None,
            "rows": LABELS, "columns": columns, "confusion_matrix": matrix, "per_class": per_class}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("manifest", type=Path, help="CSV with image,label columns; paths relative to CSV")
    parser.add_argument("--consented", action="store_true", required=True)
    parser.add_argument("--quality-config")
    parser.add_argument("--threads", type=int, default=1)
    args = parser.parse_args()
    with args.manifest.open(newline="", encoding="utf-8-sig") as source:
        reader = csv.DictReader(source)
        if not reader.fieldnames or not {"image", "label"} <= set(reader.fieldnames):
            raise ValueError("Manifest requires image,label columns")
        rows = list(reader)
    if any(row["label"] not in LABELS for row in rows):
        raise ValueError("Labels must be oriented, diverted or obscured")
    runtime = Runtime(load_quality(args.quality_config), args.threads)
    pairs = []
    for row in rows:
        frame = cv2.imread(str(args.manifest.parent / row["image"]))
        if frame is None:
            raise ValueError("An evaluation image could not be read")
        people = runtime.process(frame)["people"]
        # Ambiguous multi-person images cannot be matched to a single ground truth.
        prediction = people[0]["label"] if len(people) == 1 else "insufficient_evidence"
        pairs.append((row["label"], prediction))
    print(json.dumps(metrics(pairs), indent=2))


if __name__ == "__main__":
    main()
