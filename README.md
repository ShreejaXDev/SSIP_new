# VargDarpan 2.0

Fresh implementation of the VargDarpan classroom attendance and academic analytics platform.

## Repository status

Phase 1 established the React + TypeScript + Vite frontend shell and FastAPI service. Phase 2 added normalized PostgreSQL models, Alembic, signed-token authentication, and department-scoped academic/timetable APIs. Phase 3 added the Admin dashboard, staff/student account management, academic structure management, and consent records. Phase 4 added the Faculty lecture, attendance, history, and reporting workflow. Phase 5 added the HOD workspace and department-level timetable, student, faculty, and lecture oversight. Phase 6 added the isolated local vision pipeline and evaluation tools. Phase 7 adds the authenticated observation bridge from a vision runner into lecture reports. The logo and primary palette come from the original VargDarpan repository at revision a27a0a1. Neon credentials are not committed; set `DATABASE_URL` in `backend/.env` before applying migrations.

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

Alternatively, to seed the default **Admin**, **HOD**, and **Faculty** accounts (with department-scoped profiles for HOD and Faculty), run:

```powershell
cd backend
.\.venv\Scripts\python.exe -m app.seed_roles
```

### Default Role-Based Login Credentials

| Role | Login Path | Email | Password | Access Scope |
| :--- | :--- | :--- | :--- | :--- |
| **Admin** | `/login` | `admin@charusat.ac.in` | `admin@123` | Full system administration (staff, students, academic structure, departments) |
| **HOD** | `/hod/login` | `hod@charusat.ac.in` | `hod@123` | Department-scoped HOD dashboard, department timetable, students, faculty, and lectures |
| **Faculty** | `/faculty/login` | `faculty@charusat.ac.in` | `faculty@123` | Faculty workspace, personal timetable, classroom sessions, reports, and history |

> **Note:** Change these demo passwords in production or via the Profile page after signing in.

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
