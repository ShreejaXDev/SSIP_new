"""Count occupied target regions in the two legacy composite fixtures."""
import argparse
from pathlib import Path
import cv2
from faces import Faces


def check(folder):
    detector = Faces()
    grid = [(x-50, y-60, x+50, y+40) for y in (320, 540) for x in (180, 400, 640, 880, 1100)]
    for name, regions in [('single_student.jpg', [(230,100,410,280)]),
                          ('classroom_10_students.jpg', grid)]:
        frame = cv2.imread(str(folder/name))
        if frame is None:
            raise ValueError('Missing composite image')
        for cutoff in (.85, .7, .5):
            detector.detector.setScoreThreshold(cutoff)
            rows = detector.detect(frame)
            hits = {i for x,y,w,h,*_ in rows for i,(a,b,c,d) in enumerate(regions)
                    if a <= x+w/2 <= c and b <= y+h/2 <= d}
            print(name, cutoff, 'regions', len(hits), '/', len(regions), 'extra', len(rows)-len(hits))


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('folder', type=Path)
    check(parser.parse_args().folder)
