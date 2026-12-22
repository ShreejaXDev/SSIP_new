# Anonymous MobileNetV2 testing

This standalone utility runs a person detector and a pretrained crop classifier locally. It does not call VargDarpan APIs, identify people, retain frames or write database records. Use it only with institutionally authorized, consenting participants. Predictions describe visual orientation and do not measure attention or learning. Do not use them for grading or discipline.

## Setup

Use the existing `ml_training/.venv` environment. The local `ml_training/weights/yolo11n-pose.pt` must be present and match the checksum in `runtime.py`. The detector uses its person boxes and keypoint confidence for quality checks. No face recognition is used.

From `ml_training` in PowerShell

```powershell
.\.venv\Scripts\python.exe pretrained_engagement_test\setup_weights.py
.\.venv\Scripts\python.exe -m pytest pretrained_engagement_test\test_quality.py -q
.\.venv\Scripts\python.exe pretrained_engagement_test\image_test.py --consented path\to\image.jpg
.\.venv\Scripts\python.exe pretrained_engagement_test\webcam_test.py --consented --camera 0
.\.venv\Scripts\python.exe pretrained_engagement_test\benchmark.py --consented --repeat 20 path\to\image.jpg
```

Press Q or Escape to close the camera. Check operating-system camera permissions if it cannot open. Nothing is recorded. Avoid capturing bystanders.

For independently labeled evaluation, prepare a private CSV with `image,label` columns. Use one visible person per image with some margin around the person. Labels are `oriented`, `diverted` or `obscured`. Paths are relative to the CSV. Do not commit the CSV or images.

```powershell
.\.venv\Scripts\python.exe pretrained_engagement_test\evaluate.py private\authorized_labels.csv --consented
```

The evaluator reports abstentions, coverage, a three-row/four-column confusion matrix and per-class metrics. Multiple or zero detections are counted as insufficient evidence. Metrics depend on independently verified labels and representative samples.

## Model details

The [model card](https://huggingface.co/ummanmm/classroom-engagement-mobilenet) describes YOLOv8-nano person bounding-box crops. The exact padding and resize policy used during training is undocumented. This utility uses the existing YOLO11 pose person boxes, resizes each accepted crop directly to 224 × 224, converts BGR to RGB and applies standard ImageNet normalization. This difference can affect results.

The pinned checkpoint is loaded strictly into torchvision MobileNetV2 with a 1280-to-3 linear head using PyTorch's weights-only loader. The SHA-256 is checked before loading. Softmax values are uncalibrated model outputs, not validated probabilities of attention. The checkpoint is stored under the ignored local cache.

## Quality thresholds

Defaults require a 64 × 96 pixel crop, detector confidence of at least 0.45, at least 45% of 17 keypoints with confidence at least 0.5, at least two visible torso keypoints, and grayscale Laplacian variance of at least 45. These are heuristics. Keypoint visibility and blur checks cannot reliably detect all occlusion.

Add `--debug` to the webcam command to print frame size, original YOLO pixel coordinates, clipped slice coordinates, crop dimensions, overflow and quality once per second. Image JSON uses `original_box` and `box` for the original and clipped coordinates. Coordinates are left, top, right, bottom. Starts round down and exclusive ends round up. YOLO may already have limited the box to the image.

Boxes exceeding the frame by more than `edge_margin` (default 2 pixels) are rejected. Boxes near an edge must show both shoulders and at least two head landmarks clear of the border. Failure gives `edge_visibility`.

For bottom-only crops with no visible lower-body landmarks, the experimental upper-body rule checks the same visibility fraction across 11 upper landmarks. It requires four head landmarks, a median head position above both shoulders and a horizontal shoulder separation of at least 20% of crop width. Set `"allow_upper_body": false` to use only the original 17-point test. Size, blur, detector and torso checks still apply. The author's [demo](https://huggingface.co/spaces/ummanmm/Classroom-Engagement-Demo/blob/main/app.py) accepts a supplied crop and does not specify a minimum body extent. Upper-body prediction accuracy remains unverified.

Override any fields using a local JSON file passed with `--quality-config`. For example, `{"min_width": 80, "min_height": 120, "min_blur_variance": 60}`. Field names are defined in `runtime.py`.

Rejected crops return `insufficient_evidence` and receive no classifier output. No detected person produces a frame-level `no_person` result. The classifier's obscured class is separate from the quality gate.

## Measurements and limitations

Frame timing includes detection, quality checks and crop inference. Crop inference timing excludes preprocessing. Benchmark FPS is processing throughput, excluding camera capture and display. CPU percentage is process CPU time divided by wall time and can exceed 100% on multiple cores. The benchmark groups results by detected person count.

No real classroom accuracy or multi-person throughput is established until authorized samples are evaluated. Results may be sensitive to lighting, camera angle, crop differences and domain shift.
