# Phase 7 integration checkpoint

The lecture workflow now has a backend boundary for a local vision runner.

## Observation bridge

After a lecture enters `engagement_monitoring`, an authenticated Faculty member or department-scoped HOD can send a batch to `POST /api/faculty/lectures/{session_id}/vision-observations`.

Each observation contains its timestamp, optional enrolled student ID, optional score from 0 to 1, category, confidence, quality, indicator data, and temporary tracker ID. Batches are limited to 500 observations. Student IDs are checked against the lecture division. Unknown or ambiguous tracks can be stored with a null student ID.

When the lecture ends, scored observations are grouped by student. The server stores the mean score, derives the configured category thresholds, and records evidence minutes. A lecture with no scored observations retains insufficient evidence in its report.

## Current connection boundary

The standalone `ml_training` pipeline produces observations and the API accepts the same shape. The browser classroom page still uses its local preview and manual attendance controls. A process that reads camera frames and calls this endpoint has not been deployed inside FastAPI or the browser. This keeps model execution separate from the API until labeled evaluation and key management are complete.

## Verification

- Backend workflow test sends two scored observations and verifies a 0.75 student summary and report average.
- The same test verifies lecture ownership and division checks.
- ML tests cover observation extraction, missing evidence, split guards, face consent, calibration, and tracking.
- No raw frames or face vectors are persisted by the bridge endpoint.
