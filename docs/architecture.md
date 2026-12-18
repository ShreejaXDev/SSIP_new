# Phase 2 architecture

## Ownership boundaries

- `User` holds credentials and one of the three roles: Admin, Faculty, or HOD.
- Faculty and HOD profiles link to a Department. Student records link to a Division; divisions bind department, academic year, and semester.
- Faculty subject assignments bind faculty, subject, division, and academic year. Timetable entries require this assignment and validate both faculty and division overlaps.
- Lecture sessions snapshot timetable/faculty/subject/division ownership. Attendance is unique per student/session. Engagement observations and summaries are session-scoped, with nullable student identity for uncertain attribution.
- Face enrollment metadata is linked one-to-one to a student and holds only an encrypted embedding payload with consent timestamp/model version; key management and the enrollment workflow are deferred to the camera phase. Administrative writes create audit events without copying submitted personal data into the audit record.

## API surface

- `POST /api/auth/login`, `GET /api/auth/me`
- `POST /api/users` (Admin provisions Faculty/HOD; Admin self-provisioning is intentionally out of band)
- `GET/PATCH /api/users`, `GET /api/users/{id}` (Admin only; provisioning and account deactivation)
- `GET/POST /api/departments`
- `POST/GET /api/academic-years`, `POST/GET /api/semesters`, `POST/GET /api/divisions`
- `POST/GET /api/subjects`, `POST /api/faculty-assignments`
- `POST/GET/PUT/DELETE /api/timetable`
- `GET /api/health`

Admin APIs may span departments. HOD list/timetable queries are filtered by the linked department; Faculty timetable queries are filtered to the authenticated faculty profile. Timetable creation for HOD additionally checks every referenced record belongs to that department.

## Migration and database

Set `DATABASE_URL` to a Neon PostgreSQL SQLAlchemy URL (for example `postgresql+psycopg://...?...sslmode=require`) then run `alembic upgrade head` from `backend/`. The initial migration derives DDL from SQLAlchemy metadata. Local default SQLite allows API startup and tests without cloud credentials; production settings reject SQLite and weak/default JWT secrets.

## Known next work

Add student CRUD and faculty profile management, plus broader authorization tests. Add Alembic incremental migrations rather than editing the baseline after it is deployed. Neon connectivity cannot be claimed until a real project URL is configured and a migration is applied.
