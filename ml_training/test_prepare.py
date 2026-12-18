import csv
import json
import cv2
import numpy as np
import pytest
import prepare
from engagement import train


def setup_files(folder):
    prepare.template(folder)
    clips = ['session,split,video,boxes,consent']
    labels = ['session,student,window,label']
    for i, split in enumerate(['train','validation','test']):
        clips.append(f'{i},{split},{i}.avi,boxes.csv,yes')
        (folder/f'{i}.avi').write_bytes(bytes([i]))
        for j, label in enumerate(['low','moderate','high']):
            labels.append(f'{i},s{i},{j},{label}')
    (folder/'clips.csv').write_text('\n'.join(clips))
    (folder/'labels.csv').write_text('\n'.join(labels))


def test_coverage(tmp_path, monkeypatch):
    setup_files(tmp_path)
    def fake(video, boxes, labels, device, hz):
        return {(p,w): [[w*15+t, .9, w, 0, 0] for t in range(9)]
                for p,w in labels if p != 's2'}
    monkeypatch.setattr(prepare, 'extract', fake)
    assert prepare.prepare(tmp_path) == {'usable': 6, 'insufficient': 3}
    train(tmp_path/'windows.csv', tmp_path/'model.json')
    metrics = json.loads((tmp_path/'model.metrics.json').read_text())['test']
    assert metrics['coverage'] == 0 and metrics['accuracy_when_scored'] is None
    assert metrics['windows'] == 3
    with pytest.raises(FileExistsError):
        prepare.prepare(tmp_path)


def test_guards(tmp_path):
    setup_files(tmp_path)
    clips = tmp_path/'clips.csv'
    original = clips.read_text()
    prepare.template(tmp_path)
    assert clips.read_text() == original
    clips.write_text(original.replace('yes','no'))
    with pytest.raises(ValueError, match='consented'):
        prepare.manifest(tmp_path)
    clips.write_text(original.replace('1.avi','0.avi'))
    with pytest.raises(ValueError, match='Repeated video'):
        prepare.manifest(tmp_path)
    labels = tmp_path/'labels.csv'
    labels.write_text(labels.read_text().replace('s2','s1'))
    with pytest.raises(ValueError, match='more than one split'):
        prepare.manifest(tmp_path)


def test_ambiguity():
    box = [0,0,10,10]
    result = {'boxes': {1: box}, 'observations': [{'track': 1}]}
    assert list(prepare.associate({'a':box}, result)) == [('a', {'track': 1})]
    assert not list(prepare.associate({'a':box,'b':box}, result))
    result['boxes'][2] = box
    assert not list(prepare.associate({'a':box}, result))


def test_blank_clip_real_pipeline(tmp_path):
    prepare.template(tmp_path)
    video = tmp_path/'blank.avi'
    writer = cv2.VideoWriter(str(video), cv2.VideoWriter_fourcc(*'MJPG'), 5, (320,240))
    try:
        assert writer.isOpened()
        for _ in range(3):
            writer.write(np.zeros((240,320,3), dtype=np.uint8))
    finally:
        writer.release()
    with (tmp_path/'clips.csv').open('a') as f:
        f.write('session1,test,blank.avi,boxes.csv,yes\n')
    with (tmp_path/'boxes.csv').open('a') as f:
        for i in range(3):
            f.write(f'{i},p,1,1,150,200\n')
    with (tmp_path/'labels.csv').open('a') as f:
        f.write('session1,p,0,high\n')
    assert prepare.prepare(tmp_path) == {'insufficient': 1}
    with (tmp_path/'windows.csv').open() as f:
        row = next(csv.DictReader(f))
    assert row['status'] == 'missing' and row['yaw'] == ''
