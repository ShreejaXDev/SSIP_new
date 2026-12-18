import numpy as np
import pytest
from calibrate import calibrate
from tracking import Scores, read_boxes


def test_calibrate_uses_only_validation():
    a, b, c, d = np.eye(128, dtype=np.float32)[:4]
    gallery = {'a': a, 'b': b}
    valid = [('a', a), ('c', c)]
    result = calibrate(gallery, valid, [('b', a), ('d', b)], 0)
    assert result['validation']['accuracy'] == 1
    assert result['test']['wrong_id'] == 1
    assert result['test']['false_positive'] == 1
    assert result['settings'] == calibrate(gallery, valid, [('b', b), ('d', d)], 0)['settings']
    with pytest.raises(ValueError, match='disjoint'):
        calibrate(gallery, valid, valid, 0)
    with pytest.raises(ValueError, match='No viable'):
        calibrate(gallery, [('a', a), ('c', a)], [('b', b), ('d', d)], 0)


def test_tracking_one_to_one_and_occlusion():
    s = Scores()
    a, b = [0,0,10,10], [20,0,30,10]
    s.update({'a': a, 'b': b}, {1: a, 2: b, 3: b})
    s.update({'a': a}, {})
    s.update({'a': a, 'b': b}, {1: b, 2: a})
    assert s.report() == dict(frames=3, matched=4, extra=1, missed=1, switches=2,
                              precision=.8, recall=.8)


def test_dense_annotations(tmp_path):
    path = tmp_path/'boxes.csv'
    header = 'frame,person,left,top,right,bottom\n'
    path.write_text(header+'0,-,,,,\n1,a,0,0,10,10\n')
    assert read_boxes(path)[0] == {}
    path.write_text(header+'1,a,0,0,10,10\n')
    with pytest.raises(ValueError, match='every frame'):
        read_boxes(path)
