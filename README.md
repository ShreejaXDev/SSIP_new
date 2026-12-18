# VargDarpan 2.0

Fresh implementation of the VargDarpan classroom attendance and academic analytics platform.

## Repository status

Phase 1 established the React + TypeScript + Vite frontend shell and FastAPI service. Phase 2 added normalized PostgreSQL models, Alembic, signed-token authentication, and department-scoped academic/timetable APIs. Phase 3 added the Admin dashboard, staff/student account management, academic structure management, and consent records. Phase 4 added the Faculty lecture, attendance, history, and reporting workflow. Phase 5 adds the HOD workspace and department-level timetable, student, faculty, and lecture oversight. The visual style is a temporary foundation because the legacy repository URL and assets were not included; the original brand can be applied after those references are supplied. Neon credentials are not committed; set `DATABASE_URL` in `backend/.env` before applying migrations.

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

## Security notes

Never commit secrets, raw student images, private datasets, or biometric information.

## Delivery boundaries

This checkpoint covers the foundation, Admin, Faculty, and HOD workflows. The classroom page provides a local camera preview and manual attendance controls. Camera frames are not uploaded, facial recognition is not active, and engagement scores are not inferred; reports clearly label missing engagement evidence. The camera-based enrollment, recognition, and engagement pipeline remain outstanding. The Admin consent flow records choice only; it does not claim to enroll a biometric template. No model training or performance claim is made here. See [`docs/phase4_faculty.md`](docs/phase4_faculty.md) and [`docs/phase5_hod.md`](docs/phase5_hod.md) for workflow boundaries.
