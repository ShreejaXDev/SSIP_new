# Phase 3: Admin panel

The Admin UI is role-gated and uses the authenticated API for all displayed records. It includes the dashboard counts, Faculty and HOD registration/profile editing/deactivation, Student registration/edit/deactivation, academic year/semester/division/subject creation, faculty subject/division assignments, Admin profile editing, and password changes.

The API validates duplicate email, employee ID, enrollment number and per-division roll number. Faculty and HOD profiles must reference an existing department; students must reference a division. Administrative mutations are audited.

## Biometric consent boundary

The student panel can record consent or withdrawal. It does not capture or retain a face image, and it does not claim a student is enrolled. The API reports `consented_pending` until the later face-recognition phase actually creates an encrypted embedding. Withdrawing consent deactivates an existing embedding.

## Setup notes

Set the local `backend/.env`, run `alembic upgrade head`, create the first Admin account with `python -m app.bootstrap_admin`, and start the FastAPI and Vite servers. Profile photos currently use a URL field; a protected upload store is not part of this checkpoint.
