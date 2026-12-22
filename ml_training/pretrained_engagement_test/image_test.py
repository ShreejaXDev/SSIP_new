"""Inspect authorized images without saving frames or identities."""
import argparse
import json
import time

import cv2

from runtime import Runtime, load_quality


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("images", nargs="+")
    parser.add_argument("--consented", action="store_true", required=True)
    parser.add_argument("--quality-config")
    parser.add_argument("--threads", type=int, default=1)
    args = parser.parse_args()
    runtime = Runtime(load_quality(args.quality_config), args.threads)
    print(json.dumps({"classifier_init_ms": runtime.classifier_init_ms, "detector_init_ms": runtime.detector_init_ms}))
    for path in args.images:
        frame = cv2.imread(path)
        print(json.dumps({"image": path, **runtime.process(frame)}))


if __name__ == "__main__":
    main()
