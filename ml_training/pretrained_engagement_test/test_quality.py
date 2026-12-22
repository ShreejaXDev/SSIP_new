import numpy as np

from runtime import Quality, quality_check


def test_quality_rejects_invalid_small_flat_and_occluded():
    frame = np.zeros((300, 300, 3), dtype=np.uint8)
    points = np.ones(17)
    config = Quality()
    assert quality_check(None, [10, 10, 100, 150], points, .9, config)[1] == "invalid_image"
    assert quality_check(frame, [10, 10, 30, 40], points, .9, config)[1] == "small_crop"
    assert quality_check(frame, [10, 10, 100, 150], points, .9, config)[1] == "blurred_or_flat"
    assert quality_check(frame, [10, 10, 100, 150], np.zeros(17), .9, config)[1] == "possible_occlusion"
    assert quality_check(frame, [0, 10, 100, 150], points, .9, config)[1] == "clipped_crop"


def test_quality_accepts_sharp_visible_crop():
    frame = np.zeros((300, 300, 3), dtype=np.uint8)
    frame[::2, ::2] = 255
    crop, reason = quality_check(frame, [10, 10, 150, 200], np.ones(17), .9, Quality())
    assert reason == "accepted" and crop is not None


def test_edge_requires_visible_head_and_shoulders_and_preserves_blur_gate():
    frame = np.zeros((200, 200, 3), dtype=np.uint8)
    frame[::2, ::2] = 255
    xy = np.full((17, 2), 90.)
    info = {}

    def check(bottom):
        return quality_check(frame, [40.8, 50.2, 140.1, bottom], np.ones(17), .9,
                             Quality(), xy=xy, debug=info)

    crop, reason = check(200.4)
    assert reason == "accepted" and crop.shape == (150, 101, 3)
    assert info["box"] == [40, 50, 141, 200]
    assert check(210)[1] == "clipped_crop"
    xy[5, 1] = 199
    assert check(200)[1] == "edge_visibility"
    xy[5, 1] = 90
    frame.fill(0)
    assert check(200)[1] == "blurred_or_flat"


def test_bottom_only_upper_body_requires_clear_head_shoulders_and_sharpness():
    frame = np.zeros((480, 640, 3), dtype=np.uint8)
    frame[::2, ::2] = 255
    xy = np.full((17, 2), [320., 265.])
    xy[5:7] = [[220, 400], [435, 400]]
    conf = np.zeros(17)
    conf[:7] = .9
    info = {}

    def check(config=Quality()):
        return quality_check(frame, [172, 204, 510, 480], conf, .9, config, xy=xy, debug=info)[1]

    assert check(Quality(allow_upper_body=False)) == "possible_occlusion"
    assert check() == "accepted" and info["visibility_scope"] == "upper"
    assert check(Quality(min_visible_fraction=.8)) == "possible_occlusion"
    conf[6] = 0
    assert check() == "edge_visibility"
    conf[6] = .9
    frame.fill(0)
    assert check() == "blurred_or_flat"


def test_invalid_and_outside_geometry():
    frame = np.zeros((200, 200, 3), dtype=np.uint8)
    for box in ([12, 20, 10, 150], [np.nan, 0, 150, 170], [-120, 10, -5, 150]):
        assert quality_check(frame, box, np.ones(17), .9, Quality())[1] == "invalid_crop"
