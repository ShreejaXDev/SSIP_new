"""Display anonymous, transient person-crop predictions. No frames are saved."""
import argparse
import time
from collections import deque

import cv2

from runtime import Runtime, load_quality


def caption(frame, text, x, y, color):
    font = cv2.FONT_HERSHEY_SIMPLEX
    width = cv2.getTextSize(text, font, .5, 1)[0][0]
    scale = .5 * min(1, (frame.shape[1] - 10) / max(width, 1))
    width = cv2.getTextSize(text, font, scale, 1)[0][0]
    x = max(0, min(x, frame.shape[1] - width - 10))
    y = max(20, y)
    cv2.rectangle(frame, (x, y-19), (x+width+9, y+5), (25, 25, 25), -1)
    cv2.putText(frame, text, (x+4, y), font, scale, color, 1, cv2.LINE_AA)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--consented", action="store_true", required=True)
    parser.add_argument("--camera", type=int, default=0)
    parser.add_argument("--debug", action="store_true", help="Print crop geometry once per second")
    parser.add_argument("--quality-config")
    parser.add_argument("--threads", type=int, default=1)
    args = parser.parse_args()
    runtime = Runtime(load_quality(args.quality_config), args.threads)
    print(f"Classifier init {runtime.classifier_init_ms:.1f} ms, detector init {runtime.detector_init_ms:.1f} ms")
    camera = cv2.VideoCapture(args.camera)
    if not camera.isOpened():
        camera.release()
        raise SystemExit("Cannot open camera. Check permissions, device index and other camera applications.")
    samples = deque(maxlen=60)
    next_debug = 0
    try:
        while True:
            ok, frame = camera.read()
            if not ok or frame is None:
                raise RuntimeError("Camera stopped providing frames")
            wall, cpu = time.perf_counter(), time.process_time()
            result = runtime.process(frame)
            cpu_ms = (time.process_time() - cpu) * 1000
            wall_ms = (time.perf_counter() - wall) * 1000
            samples.append((wall_ms, cpu_ms))
            if args.debug and wall >= next_debug:
                next_debug = wall + 1
                print(f"Frame {frame.shape[1]}x{frame.shape[0]} | {result['quality']}")
                for item in result["people"]:
                    print(f"original={item['original_box']} clipped={item['box']} "
                          f"size={item['width']}x{item['height']} overflow_px={item.get('overflow_px')} "
                          f"quality={item['quality']} scope={item.get('visibility_scope')} "
                          f"points={item.get('visible_points')}/{item.get('required_points')} required "
                          f"head={item.get('head_points')} shoulders={item.get('shoulders')} "
                          f"sharpness={item.get('sharpness')}", flush=True)
            for item in result["people"]:
                if not item["box"] or not item["width"] or not item["height"]:
                    continue
                x1, y1, x2, y2 = item["box"]
                label = item["label"]
                if label != "insufficient_evidence":
                    label += f" {item['confidence']:.0%} {item['inference_ms']:.1f}ms"
                else:
                    label = "Skipped | " + item["quality"].replace("_", " ")
                cv2.rectangle(frame, (x1, y1), (x2 - 1, y2 - 1), (0, 180, 255), 2)
                caption(frame, label, x1, max(48, y1 - 6), (0, 190, 255))
            avg_ms = sum(s[0] for s in samples) / len(samples)
            cpu_pct = 100 * sum(s[1] for s in samples) / max(1e-9, sum(s[0] for s in samples))
            text = (f"People {len(result['people'])} | "
                    f"{wall_ms:.1f} ms | processing {1000/max(avg_ms, .001):.1f} fps | CPU {cpu_pct:.0f}%")
            caption(frame, text, 0, 20, (0, 255, 255))
            cv2.imshow("Anonymous activity test - Q to exit", frame)
            if cv2.waitKey(1) & 0xff in (ord("q"), 27):
                break
    finally:
        camera.release()
        cv2.destroyAllWindows()


if __name__ == "__main__":
    main()
