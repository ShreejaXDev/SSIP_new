"""Measure processing on authorized images. Does not save images or predictions."""
import argparse
import json
import time
from collections import defaultdict

import cv2

from runtime import Runtime, load_quality


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("images", nargs="+")
    parser.add_argument("--consented", action="store_true", required=True)
    parser.add_argument("--repeat", type=int, default=20)
    parser.add_argument("--quality-config")
    parser.add_argument("--threads", type=int, default=1)
    args = parser.parse_args()
    if args.repeat < 1:
        parser.error("--repeat must be positive")
    runtime = Runtime(load_quality(args.quality_config), args.threads)
    groups = defaultdict(list)
    for path in args.images:
        frame = cv2.imread(path)
        if frame is None:
            raise ValueError("An input image could not be read")
        runtime.process(frame)  # Warm up the detector.
        for _ in range(args.repeat):
            wall, cpu = time.perf_counter(), time.process_time()
            result = runtime.process(frame)
            elapsed = time.perf_counter() - wall
            cpu_elapsed = time.process_time() - cpu
            crops = [p["inference_ms"] for p in result["people"] if "inference_ms" in p]
            groups[len(result["people"])].append((elapsed, cpu_elapsed, result["detection_ms"], crops))
    summary = {}
    for count, rows in sorted(groups.items()):
        wall = sum(row[0] for row in rows)
        crops = [ms for row in rows for ms in row[3]]
        summary[str(count)] = {"frames": len(rows), "mean_frame_ms": 1000 * wall / len(rows),
                               "processing_fps": len(rows) / wall,
                               "mean_detection_ms": sum(row[2] for row in rows) / len(rows),
                               "accepted_crops": len(crops),
                               "mean_crop_inference_ms": sum(crops) / len(crops) if crops else None,
                               "process_cpu_percent": 100 * sum(row[1] for row in rows) / wall}
    print(json.dumps({"classifier_init_ms": runtime.classifier_init_ms,
                      "detector_init_ms": runtime.detector_init_ms, "by_detected_people": summary}, indent=2))


if __name__ == "__main__":
    main()
