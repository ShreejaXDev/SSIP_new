"""Short local diagnostic. No gallery, database, video output or frame logs."""
import argparse
from time import perf_counter, sleep
import cv2
import numpy as np
from pipeline import Pipeline


def run(device, camera, frames, hz):
    pipeline = Pipeline(device)
    capture = cv2.VideoCapture(camera, cv2.CAP_DSHOW)
    try:
        if not capture.isOpened():
            raise RuntimeError('Camera unavailable')
        for phase in ('attendance', 'engagement'):
            times = []
            counts = dict.fromkeys(['people', 'faces', 'encoded', 'tracks', 'landmarks'], 0)
            features = 0
            for _ in range(frames + 1):
                start = perf_counter()
                ok, frame = capture.read()
                if not ok or frame is None:
                    raise RuntimeError('Camera disconnected')
                t = perf_counter()
                result = pipeline.process(frame, t, {}, phase)
                elapsed = perf_counter() - t
                if _:
                    times.append(elapsed)
                    for name in counts:
                        counts[name] += result[name]
                    features += len(result['observations'])
                sleep(max(0, 1/hz - (perf_counter()-start)))
            print(device, phase, frames, counts, 'feature rows', features,
                  'median/p95 ms', np.round(np.percentile(times, [50,95])*1000, 1), flush=True)
    finally:
        capture.release()
        pipeline.close()


if __name__ == '__main__':
    p = argparse.ArgumentParser()
    p.add_argument('--devices', nargs='+', default=['cpu'])
    p.add_argument('--camera', type=int, default=0)
    p.add_argument('--frames', type=int, default=12)
    p.add_argument('--hz', type=float, default=5)
    args = p.parse_args()
    if args.frames < 1 or args.hz <= 0:
        p.error('Use positive frames and sampling rate')
    # Selecting CPU in Ultralytics hides CUDA for the remainder of this process.
    for device in sorted(args.devices, key=lambda d: d == 'cpu'):
        run(device, args.camera, args.frames, args.hz)
