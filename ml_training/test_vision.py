import os
import numpy as np
import pytest
from cryptography.exceptions import InvalidTag
from faces import gallery_for, match, seal, unit, Faces
from engagement import features, predict, train


def test_consent_and_binding():
    key = os.urandom(32)
    v = unit(np.ones(128))
    blob = seal(key, 'a', v)
    records = [('a', 'A', True, True, blob), ('b', 'B', True, True, blob),
               ('c', 'A', False, True, blob), ('d', 'A', True, False, blob)]
    gallery = gallery_for(key, 'A', records)
    assert list(gallery) == ['a']
    assert match(v, gallery) == 'a'
    with pytest.raises(InvalidTag):
        gallery_for(key, 'B', records)
    with pytest.raises(PermissionError):
        Faces.enroll(None, None, 'a', key, False)


def test_ambiguous_and_unknown():
    v = unit(np.ones(128))
    assert match(v, {'a': v, 'b': v}) is None
    assert match(v, {'a': -v}) is None
    with pytest.raises(ValueError):
        unit(np.zeros(128))


def test_sparse_and_untrained():
    samples = [[i, .8, 0, 0, 0, 0] for i in range(10)]
    assert features(samples).shape == (9,)
    assert features([row[:-1] + [None] for row in samples]).shape == (9,)
    assert features(samples[:5]) is None
    assert features(samples[:4] + samples[6:]) is None
    assert predict(None, samples) == ('insufficient_evidence', None)


def test_split_guard(tmp_path):
    path = tmp_path/'data.csv'
    path.write_text('student,session,window,split,label,seconds,quality,yaw,pitch,lean,wrist_height\n'
                    'a,1,1,train,low,1,1,1,1,1,1\na,2,1,test,high,1,1,1,1,1,1\n')
    with pytest.raises(ValueError, match='overlapping'):
        train(path, tmp_path/'model.json')


def test_attendance_once():
    from pipeline import Attendance
    a = Attendance()
    assert a.confirm(1, 'a', 0) is None
    assert a.confirm(1, 'a', 1) == ('a', True)
    assert a.confirm(2, 'a', 2) is None
    assert a.confirm(2, 'a', 3) == ('a', False)
    assert a.confirm(2, 'a', 9) is None


def test_training_roundtrip(tmp_path):
    import json
    source = tmp_path/'windows.csv'
    rows = ['student,session,window,split,label,seconds,quality,yaw,pitch,lean']
    for split in ('train', 'validation', 'test'):
        for i, label in enumerate(('low', 'moderate', 'high')):
            for t in range(9):
                rows.append(f'{split}{i},{split},1,{split},{label},{t},1,{i},1,1')
    source.write_text('\n'.join(rows))
    output = tmp_path/'fixture.json'
    train(source, output)
    model = json.loads(output.read_text())
    _, confidence = predict(model, [[t, 1, 1, 1, 1] for t in range(9)])
    assert 0 <= confidence <= 1


def test_evaluator_skips_nonconsenting_files(tmp_path):
    from evaluate_faces import evaluate
    path = tmp_path/'manifest.csv'
    path.write_text('person,file,consent,split\na,missing.png,no,enroll\n')
    with pytest.raises(ValueError, match='reference'):
        evaluate(path)
