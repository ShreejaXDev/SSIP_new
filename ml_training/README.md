# Phase 6 | Local vision experiments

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
