# Phase 6 | Local vision experiments

## Preparing consented classroom recordings

From ml_training with the environment activated and weights installed, run
`python prepare.py private/classroom --init` to create empty CSV templates. Existing files are preserved.

1. In clips.csv use one constant-frame-rate local video per session. Supply a stable session pseudonym, split (train, validation or test), video filename, corresponding boxes filename and consent. Enter yes only when everyone recorded has consented to this use. File paths are relative to the manifest folder. Keep each student and lecture in one split. Use consistent pseudonyms throughout. Exact repeated files are rejected, but you must group re-encoded or trimmed copies yourself.
2. Copy boxes.csv for each session. Follow the tracking format below, matching person to the student pseudonym. Use original frame numbers and pixel coordinates.
3. In labels.csv use one row per session, student and zero-based 15-second window. Window 0 covers seconds 0 through just before 15. Use independent labels of low, moderate or high observable participation. Define the rubric per activity before annotation, have reviewers label independently and document excluded disagreements. Omit unobservable windows from human labels. Include all three classes in training.
4. Run `python prepare.py private/classroom --hz 5` (add `--device 0` for CUDA). Processing uses face detection, landmarks and pose without creating face embeddings. A track must overlap exactly one annotation at IoU ≥ 0.5 and vice versa. Ambiguous pairs are skipped. The extractor refuses to replace an existing windows.csv.
5. Run `python engagement.py private/classroom/windows.csv private/classroom/model.json`. Read model.metrics.json for validation and test results. Coverage is the fraction of labeled windows receiving predictions. Accuracy counts abstentions as misses. Accuracy when scored excludes abstentions and is null at zero coverage. Missing windows remain in the evaluation denominator. The training script excludes them from fitting.

Keep videos, annotations, outputs and derived features under private/. The consent field records an operator assertion. The tool cannot verify consent or labels. The automated checks use temporary fixtures, including a blank video, and provide no evidence of classroom accuracy.

## Legacy review and evaluation

At [reference revision a27a0a1](https://github.com/ThummarDarshan/SSIP/tree/a27a0a1904f3baa1acd9c51ae28dcdab597e54af/classroom-engagement-ai), SFace and Face Landmarker matched the local Git blob hashes exactly. The old matcher uses a default threshold of 0.65. There is no classroom validation for transferring it. The old engagement engine includes default emotion scores when data is missing, so we excluded it.

Run `python reference_check.py PATH_TO_SAMPLE_CLASSROOM` on the old datasets/sample_classroom folder. YuNet detected 0 of 1 and 0 of 10 target regions at each cutoff (0.85, 0.70 and 0.50), with zero extra boxes. These are generated composites with a drawn fallback. No identity, tracking or engagement accuracy follows from these counts.

For a separate calibration manifest use the face CSV below with enroll, validation and test splits. Use known and unknown people in each probe split. Keep probe identities disjoint across splits and use separate enrollment sessions. Run `python calibrate.py private/calibration.csv --max-fpr 0.01` with the project’s chosen false acceptance budget. The example budget is illustrative. The grid maximizes correct known matches subject to the observed budget and zero wrong known identities on validation. Inspect sample counts, unusable images and independent test errors before passing threshold and margin to Pipeline. No settings are automatically applied.

For fully consented footage run `python tracking.py private/clip.mp4 private/boxes.csv --consented`. Annotate each zero-based frame with one row per visible person using frame,person,left,top,right,bottom in pixels and persistent pseudonyms. For an empty frame use a dash as person and leave coordinates blank. Scores use one-to-one matching at IoU ≥ 0.5. A switch counts a change from a person's last matched track, including after missed frames. Only aggregate counts, precision and recall are printed. The tracker runs without face matching.

Run from ml_training on Windows with Python 3.12. Use the existing isolated environment or create it with python -m venv .venv. For the tested NVIDIA setup install the CUDA wheels before the remaining requirements. Omit the first install command for the default PyTorch build.

```powershell
.\.venv\Scripts\Activate.ps1
python -m pip install torch==2.7.1 torchvision==0.22.1 numpy==1.26.4 --index-url https://download.pytorch.org/whl/cu126
python -m pip install -r requirements.txt
python fetch.py
python -m pytest -q
python webcam.py --devices cpu 0 --frames 12 --hz 5
```

Use --devices cpu on a CPU laptop. The diagnostic opens DirectShow camera 0, uses an empty gallery, and releases the device after the run or read failure. Use only with consent. It prints aggregate measurements. Keep private samples, manifests, keys, derived data and models outside Git. The fetch script checks the hashes recorded at initial download.

## Webcam results on the integrated laptop camera

Each row covers 12 measured frames after one warmup. Times include processing after capture, excluding startup, camera read and sampling delay. Device refers to YOLO11n pose at 416 pixels. OpenCV YuNet, SFace and MediaPipe Face Landmarker run on CPU. Counts are summed detections, never unique people.

| Device | Stage | Median ms | p95 ms | Tracked boxes | Face vectors | Pose and landmark feature rows |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| RTX 3050 6 GB | Attendance | 72.0 | 101.3 | 13 | 12 | — |
| RTX 3050 6 GB | Observation | 83.0 | 103.5 | 14 | 12 | 12 |
| CPU | Attendance | 134.3 | 142.5 | 25 | 12 | — |
| CPU | Observation | 148.6 | 155.4 | 14 | 12 | 11 |

An initial CPU run produced zero usable rows with mandatory wrist visibility. The rerun used optional wrist height. The classifier excludes wrist height. An initial CPU-first run also hid CUDA, so multi-device runs now start with GPU. Scenes were sampled sequentially. Different box counts warrant review with annotated video. No ground truth or enrolled people were used. No frames or face vectors were written to disk by the diagnostic.

## Interfaces and limits

Create a fresh Pipeline for each lecture and close it in finally. Pass increasing timestamps in seconds and an explicit attendance or engagement phase. ByteTrack IDs are temporary. A face must fall in exactly one upper body region and be the only face associated with that track. Two consecutive matches within two seconds are required. SFace cosine 0.55 and runner-up margin 0.08 are provisional. Refresh gallery_for from active, consenting division members on each consent change. Faces.enroll returns AES-GCM ciphertext bound to the student ID using a caller-managed key. App key management, withdrawal propagation, enrollment UI and database writes remain pending. The browser still uses manual attendance.

For face evaluation use python evaluate_faces.py private/faces.csv with columns person,file,consent,split. Use pseudonyms, relative paths to consented single-person images, yes for consent and enroll or probe for split. Supply one reference per known person, independent probe sessions and unknown people. Unusable probes count as rejections. Wrong known identities are reported separately. Review lighting, seating, camera angle, movement and occlusion by cohort. Evaluate tracking switches and attendance errors separately in labeled classroom video.

For engagement use python engagement.py private/windows.csv private/model.json. Columns are student,session,window,split,label,seconds,quality,yaw,pitch,lean. Use disjoint student and lecture groups for train, validation and test. Extract nonoverlapping 15-second windows with the pipeline. Yaw and pitch are degrees, lean is normalized shoulder displacement. Quality is the minimum face and shoulder detection confidence. Use independent human annotations of observable task participation (low, moderate, high) with a predefined rubric. Exclude disputed or unobservable training windows and document exclusions. Avoid assigning labels from gaze or facial expressions. Review results by activity and camera condition.

The baseline uses means, standard deviations and movement rates. It requires eight usable samples spanning five seconds with gaps at most two seconds and quality at least 0.6. Missing models and insufficient evidence abstain. Probability below 0.75 also abstains. These settings need validation. Confusion matrix order is low, moderate, high, abstain. No classroom classifier has been trained. Unit tests use temporary synthetic fixtures only. Recognition error rates, engagement metrics, tracking accuracy and generalization remain unknown. Keep the pipeline isolated from student records pending evaluation.
