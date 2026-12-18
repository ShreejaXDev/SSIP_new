# Phase 2 architecture

## Ownership boundaries

- `User` holds credentials and one of the three roles: Admin, Faculty, or HOD.
- Faculty and HOD profiles link to a Department. Student records link to a Division; divisions bind department, academic year, and semester.
- Faculty subject assignments bind faculty, subject, division, and academic year. Timetable entries require this assignment and validate both faculty and division overlaps.
- Lecture sessions snapshot timetable/faculty/subject/division ownership. Attendance is unique per student/session. Engagement observations and summaries are session-scoped, with nullable student identity for uncertain attribution.
- Face enrollment metadata is linked one-to-one to a student and holds only an encrypted embedding payload with consent timestamp/model version. Phase 3 records consent decisions, but does not capture images or create embeddings; the model service and key management are deferred to the camera/AI phase. Administrative writes create audit events without copying submitted personal data into the audit record.

## API surface

- `POST /api/auth/login`, `GET /api/auth/me`
- `PATCH /api/auth/profile`, `POST /api/auth/change-password`
- `POST /api/users` (Admin provisions Faculty/HOD; Admin self-provisioning is intentionally out of band)
- `GET/PATCH /api/users`, `GET /api/users/{id}` (Admin only; provisioning and account deactivation)
- `GET /api/admin/dashboard`
- `GET/POST /api/admin/faculty`, `GET/PATCH /api/admin/faculty/{id}`
- `GET/POST /api/admin/hods`, `GET/PATCH /api/admin/hods/{id}`
- `GET/POST/PATCH /api/students`, `GET /api/students/{id}`
- `POST /api/students/{id}/face-consent`
- `GET/POST /api/departments`
- `POST/GET /api/academic-years`, `POST/GET /api/semesters`, `POST/GET /api/divisions`
- `POST/GET /api/subjects`, `POST /api/faculty-assignments`
- `POST/GET/PUT/DELETE /api/timetable`
- `GET /api/health`

Admin APIs may span departments. HOD list/timetable queries are filtered by the linked department; Faculty timetable queries are filtered to the authenticated faculty profile. Timetable creation for HOD additionally checks every referenced record belongs to that department.

## Migration and database

Set `DATABASE_URL` to a Neon PostgreSQL SQLAlchemy URL (for example `postgresql+psycopg://...?...sslmode=require`) then run `alembic upgrade head` from `backend/`. The initial migration derives DDL from SQLAlchemy metadata. Local default SQLite allows API startup and tests without cloud credentials; production settings reject SQLite and weak/default JWT secrets.

## Known next work

Phase 3 profile photographs are currently represented by URLs; upload storage and access controls remain to be designed. Add Alembic incremental migrations rather than editing the baseline after it is deployed. The Neon schema has been migrated through `0003_user_profile`.
