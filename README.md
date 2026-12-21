# VargDarpan 2.0

Fresh implementation of the VargDarpan classroom attendance and academic analytics platform.

## Repository status

Phase 1 established the React + TypeScript + Vite frontend shell and FastAPI service. Phase 2 added normalized PostgreSQL models, Alembic, signed-token authentication, and department-scoped academic/timetable APIs. Phase 3 added the Admin dashboard, staff/student account management, academic structure management, and consent records. Phase 4 added the Faculty lecture, attendance, history, and reporting workflow. Phase 5 added the HOD workspace and department-level timetable, student, faculty, and lecture oversight. Phase 6 added the isolated local vision pipeline and evaluation tools. Phase 7 adds the authenticated observation bridge from a vision runner into lecture reports. The logo and primary palette come from the original VargDarpan repository at revision a27a0a1. Neon credentials are not committed; set `DATABASE_URL` in `backend/.env` before applying migrations.

## Project background

VargDarpan (વર્ગDarpan) began under the Student Startup and Innovation Policy (SSIP). The [original repository](https://github.com/ThummarDarshan/SSIP) documents the classroom attendance and faculty insights concept, camera workflow, and original architecture. This version preserves the brand identity and provides fresh Admin, HOD, and Faculty workspaces.

The reference used OpenCV SFace for identity matching and MediaPipe for visual features. The current repository contains local vision experiments and evaluation tools in `ml_training/` and an authenticated observation API. The browser currently provides camera preview and manual attendance controls. Classroom accuracy and automatic camera integration remain pending.

### Current workflow

1. Admin manages departments, academic structure, staff, students, and timetables.
2. Faculty opens an assigned lecture and records attendance.
3. HOD reviews department schedules, staff, students, and lecture reports.
4. Reports use saved attendance and available observations, with insufficient evidence shown when observations are missing.

See [architecture notes](docs/architecture.md), [performance measurements](docs/performance.md), and [vision documentation](ml_training/README.md).

## Layout

- `frontend/` — React, TypeScript, Vite, Tailwind, routing, API client, Recharts.
- `backend/` — FastAPI, SQLAlchemy 2, Pydantic, Alembic, auth, domain APIs.
- [ml_training/](ml_training/README.md) — Phase 6 local webcam pipeline, CPU/GPU timings, evaluation tools and required dataset formats. Classroom accuracy evaluation is pending.
- `docs/` — architecture and API notes.

## Local development

Backend (Python 3.11+):

```powershell
cd backend
py -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
Copy-Item .env.example .env
alembic upgrade head
uvicorn app.main:app --reload
```

After migrations are applied, create the first Admin interactively with `python -m app.bootstrap_admin` from `backend/`. Password entry is hidden and the value is hashed before storage.

Frontend (Node 20+):

```powershell
cd frontend
npm install
npm run dev
```

The backend health endpoint is `GET /api/health`; interactive API documentation is at `/docs` while running locally.

If the browser reports a CORS error, check `http://localhost:8000/api/health` first. The backend must be running on port 8000. Set `DATABASE_URL` in `backend/.env` to a valid current Neon URL before testing login. A placeholder URL causes the login database query to fail and can appear in the browser as a missing CORS header. Start the services from separate terminals with `uvicorn app.main:app --reload --port 8000` and `npm run dev`.

## Security notes

Never commit secrets, raw student images, private datasets, or biometric information.

## Delivery boundaries

This checkpoint covers the foundation, Admin, Faculty, HOD workflows, local vision experiments, and the authenticated observation bridge. The classroom page provides a local camera preview and manual attendance controls. The browser does not upload camera frames or run automatic recognition. The model pipeline has no labeled classroom evaluation yet, so reports continue to label missing engagement evidence. The Admin consent flow records choice only and does not create a biometric template. See [`docs/phase4_faculty.md`](docs/phase4_faculty.md), [`docs/phase5_hod.md`](docs/phase5_hod.md), and [`docs/phase7_integration.md`](docs/phase7_integration.md).
