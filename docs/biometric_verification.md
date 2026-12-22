# Laptop biometric and attendance verification

## Implementation map

1. `frontend/src/components/FaceEnrollmentPanel.tsx` captures enrollment frames and submits consent through the Admin API.
2. `frontend/src/pages/ClassroomPage.tsx` captures webcam frames. Testing sends an image to `analyze-frame`. Scheduled attendance sends two frames to `recognize-attendance`.
3. `backend/app/api/routes.py` checks roles, assigned divisions or lecture ownership before invoking recognition.
4. `backend/app/services/face_recognition.py` decodes frames, uses YuNet and SFace, decrypts AES-GCM embeddings for the active consenting division gallery and applies similarity and ambiguity thresholds.
5. `backend/app/services/lecture_workflow.py` writes testing events for Testing Mode. The scheduled attendance endpoint writes attendance after confirmation. Finalization fills missing active students as absent after the five-minute window.
6. `backend/app/models.py` defines separate testing events, attendance records, lecture reports, consent and encrypted embeddings.

## Verification results

The automated database is isolated in-memory SQLite. Synthetic vectors and simulated detections verify logic only. They do not establish recognition accuracy on people.

| ID | Steps and expected result | Actual result | Status | Evidence |
| --- | --- | --- | --- | --- |
| B01 | Load YuNet and SFace; run blank inference and encrypt/decrypt a vector. Expect real model initialization and no face. | Passed model and encryption checks. | PASS | `backend/tests/test_face_enrollment.py::test_real_yunet_no_face_and_sface_aes_gcm_roundtrip` |
| B02 | Remove weights and submit invalid vectors. Expect explicit errors. | Missing models returned 503; invalid vectors rejected. | PASS | `backend/tests/test_face_validation.py` |
| B03 | Exercise enrollment, duplicate registration, match, unknown, wrong division and deletion. Expect scoped matches and no vector in responses. | Passed using controlled synthetic inputs. | PASS | `backend/tests/test_face_enrollment.py::test_student_registration_batch_validation_and_face_workflow` |
| B04 | Remove consent, deactivate student and withdraw consent. Expect no gallery entry. | Passed. | PASS | `backend/tests/test_biometric_workflow.py::test_gallery_requires_current_consent_active_enrollment_and_division` |
| B05 | Try assigned and other faculty, HOD and Admin permissions. Expect scope enforcement. | Role and lecture ownership checks passed in isolated tests. | PASS | `backend/tests/test_foundation.py`, `backend/tests/test_testing_sessions.py` |
| C01 | Start testing, submit matched and unknown detections, stop and inspect database and reports. Expect testing events only. | Isolated database and official history checks passed. | PASS | `backend/tests/test_testing_sessions.py::test_testing_session_anytime_recognition_and_strict_isolation` |
| H01 | Submit one and two frames, repeat, manually mark absent and repeat. Expect confirmation, one record and preserved override. | Passed with simulated detections. | PASS | `backend/tests/test_biometric_workflow.py::test_scheduled_recognition_requires_two_frames_and_preserves_manual_override` |
| H02 | Start assigned lecture, attempt early finalization, finalize after advancing test time and manually correct. Expect absent fill and correct totals. | Passed with isolated test clock data. | PASS | `backend/tests/test_foundation.py::test_faculty_live_lecture_attendance_and_report_workflow` |
| D01 | Start production settings with missing, invalid, legacy and valid dedicated keys. Expect rejection except valid independent key. | Passed configuration tests. | PASS | `backend/tests/test_biometric_config.py` |
| E01 | Inspect encrypted storage and response payloads; exercise invalid image and access restrictions. Expect no embedding vectors in ordinary responses. | Automated checks passed; live deployment logs and camera failure behavior remain unverified. | PARTIAL | `backend/tests/test_face_enrollment.py`, `backend/app/services/face_recognition.py` |
| G01 | Compare actual development database counts and reports around live testing. Expect only testing events to change. | Previous read-only inspection found three encrypted embeddings. No live session was run. | BLOCKED | Manual procedure below |
| J01 | Run backend suite, frontend type check/build and selected ML logic checks. Expect successful exit. | 29 backend tests passed, frontend build passed, four selected ML logic tests passed. | PASS | `backend/tests`, `frontend`, `ml_training/test_vision.py` |

## Live verification

For each case below, record date, session ID, observed result and status. Use consenting volunteers and an isolated development environment. Never save face images or embedding vectors in the report.

| ID | Steps | Expected | Actual | Status | Evidence |
| --- | --- | --- | --- | --- | --- |
| W01 | Enroll volunteer A through Admin, open assigned Faculty Testing Mode and show A. | A identified. | No live session. | BLOCKED | Physical camera and consent required |
| W02 | Move A away and back, turn naturally. | Consistent identity. | Not measured. | NOT TESTED | Record backend responses |
| W03 | Show consenting unenrolled volunteer. | Unknown, no identity. | Not measured. | NOT TESTED | Record backend response |
| W04 | Point camera away from people. | No identity. | No live result. | NOT TESTED | Blank-image automated test covers logic only |
| W05 | Enroll B, show A and B separately and together. | Correct identities without swaps. | Not measured. | NOT TESTED | Record misses and mismatches |
| W06 | Repeat under normal, low and bright light. | Record quality and identity for each condition. | Not measured. | NOT TESTED | Record each condition |
| W07 | Deny camera permission, then disconnect camera if practical. | Clear recoverable error. | Not measured. | NOT TESTED | Record displayed error |
| I01 | Measure at least 30 valid live frames. | Report resolution, capture interval, API, YuNet, SFace and total latency plus correct, missed and false matches. | No live measurements. | BLOCKED | Requires W01–W06 and timing instrumentation |

## Controlled database check

1. Confirm the application points to the authorized development database. Use a read-only database connection for inspection.
2. Before starting Testing Mode, record counts of `attendance_records`, `lecture_reports` and `testing_recognition_events`. Record the chosen lecture session ID and counts for that session.
3. Run W01–W05 and stop Testing Mode. Repeat the counts and compare official records for the relevant lecture and division. Testing events should increase for detected faces; official attendance and reports should remain unchanged. Concurrent activity can change global counts, so compare session-scoped rows as well.
4. Run a separate scheduled lecture in the isolated environment. Check two-frame confirmation, duplicate prevention, manual correction and absent fill after five minutes. Do not alter real timetable or attendance records.

## Security and key migration

Production now requires a dedicated 64-character hexadecimal biometric key independent of the JWT secret. Development retains the legacy derivation with a warning for existing records. Gallery entries without affirmative current consent are excluded. The attendance API now enforces at least two confirmations even if a client requests one.

No hosted keys or records were changed. Before switching keys, securely back up the existing key and ciphertext, identify the key used for each record, and schedule a maintenance window. Decrypt with the original key and authenticated student ID and model version, then encrypt with the new key and a fresh nonce. Verify round trips within a transaction before committing. Abort on failure and retain a protected rollback backup. Switch the application only after migration and verify with consenting volunteers. Do not rotate the JWT secret while existing records depend on its derivation.

Live logs, real camera failure behavior, actual PostgreSQL session isolation and live latency remain unverified. Avoid logging frames, embeddings, keys or tokens. The matching threshold does not establish real-world accuracy or liveness protection.

## Decision

**PARTIAL** — the laptop POC has passing automated workflow checks. A working live demonstration cannot be certified until consenting participants complete W01–W07, the development database comparison passes, scheduled attendance is checked in the intended environment, and production key migration is resolved if needed.
