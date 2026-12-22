# Engagement analysis implementation status

## Scope

The voluntary check-in UI, endpoints and service have been removed. Historical database rows remain untouched. No migration was required. Attendance, face enrollment, recognition and Testing Mode remain separate.

Individual behavioral ratings inferred from classroom camera imagery are not implemented. The local annotation utility supports anonymous lesson-format research only. It does not identify students, extract biometric features or produce student ratings.

## Audit

| Component | Findings | Status |
| --- | --- | --- |
| YuNet and SFace | Existing backend recognition and enrollment remain in place | COMPLETED AND VERIFIED through automated tests |
| YOLO pose and MediaPipe | Existing offline experimental pipeline; CPU initialization succeeded | COMPLETED AND VERIFIED for initialization only |
| Tracking and temporal features | Experimental code in `ml_training/pipeline.py`, `tracking.py` and `engagement.py` | IMPLEMENTED BUT NOT VERIFIED for classroom performance |
| Training and calibration | Existing baseline and preparation scripts | BLOCKED for the requested trained model |
| Live activity inference | No validated model or live camera integration | NOT IMPLEMENTED |
| Reports | Existing lecture and testing reports display available evidence | COMPLETED AND VERIFIED by build and backend tests |

Files inspected include the ML pipeline, feature and tracking scripts, backend recognition and lecture services, API routes, schemas, ORM models, Alembic revisions through 0008, and classroom and report pages.

## Data and training

The private classroom CSV manifests contain zero data rows. No trained `model.json` was found in the private directory. Training, evaluation, confusion matrices and class distributions are unavailable. No synthetic data was used to train a model.

Public research sources reviewed include [OUC-CGE](https://github.com/oucyy361/OUC-CGE), which describes group-level clips, and [DAiSEE](https://arxiv.org/abs/1609.01885), which contains affective labels. Data reuse terms need confirmation. [StudentAct](https://sigmlab.com/datasets/StudentAct/) has access restrictions and activity labels. No external data was downloaded.

## Anonymous lesson-format annotation

The local tool records authorized session metadata and reviewer labels for presentation, discussion, independent work, group work, other or uncertain. It stores no video or student identifiers. Each session has one split. Two independent reviewers must agree on a usable window for export to mark it agreed. Disagreements are flagged for review.

From `ml_training`, using Python 3.12 or later

```powershell
python classroom_annotations.py private/lesson_format init
python classroom_annotations.py private/lesson_format register session-a train --authorized
python classroom_annotations.py private/lesson_format annotate session-a 0 15 reviewer-a presentation good
python classroom_annotations.py private/lesson_format annotate session-a 0 15 reviewer-b presentation good
python classroom_annotations.py private/lesson_format export private/lesson_format/export.csv
```

The commands illustrate the interface. Enter labels only after reviewing institutionally authorized material. Keep source recordings separately under the institution's retention and access rules. Use pseudonyms for reviewers. Windows start on 15-second boundaries and last 10 or 15 seconds. Split independent recording sessions before annotation. Exports refuse to overwrite existing files.

## Remaining limitations

The requested individual camera-derived activity classifier, temporal predictions and 15/30/45/60-minute camera activity reports are NOT IMPLEMENTED. The annotation tool is an offline classroom-format research aid. It is not connected to student profiles or official reports. Existing historical check-in rows were retained and are no longer accessible through the removed check-in endpoints.

Live webcam verification, latency measurements and model evaluation are BLOCKED pending an appropriate authorized study and real data. No model artifact, evaluation metrics or live screenshots are claimed.

## Validation

Run backend tests from `backend` with `.\.venv\Scripts\python.exe -m pytest -q`. Run `npm run build` from `frontend`. Run `.\.venv\Scripts\python.exe -m pytest test_classroom_annotations.py -q` from `ml_training`.
