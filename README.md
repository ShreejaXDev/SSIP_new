# VargDarpan 2.0

Fresh implementation of the VargDarpan classroom attendance and academic analytics platform.

## Repository status

This repository was empty at initialization. Phase 1 established the React + TypeScript + Vite frontend shell and FastAPI service. Phase 2 added normalized PostgreSQL models, Alembic, signed-token authentication, and department-scoped academic/timetable APIs. Phase 3 adds the Admin dashboard, staff/student account management, academic structure management, and consent records. The visual style is a temporary foundation because the legacy repository URL and assets were not included; the original brand can be applied after those references are supplied. Neon credentials are not committed; set `DATABASE_URL` in `backend/.env` before applying migrations.

## Layout

- `frontend/` — React, TypeScript, Vite, Tailwind, routing, API client, Recharts.
- `backend/` — FastAPI, SQLAlchemy 2, Pydantic, Alembic, auth, domain APIs.
- `ml_training/` — reserved for data preparation and model evaluation workflows.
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

This checkpoint covers the foundation, backend architecture, and Admin panel. Faculty and HOD dashboards, the camera-based enrollment/attendance workflows, face recognition, engagement inference, and reports are later phases. The Admin consent flow records choice only; it does not claim to enroll a biometric template. No model training or performance claim is made here.
