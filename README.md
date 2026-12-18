# VargDarpan 2.0

Fresh implementation of the VargDarpan classroom attendance and academic analytics platform.

## Repository status

This repository was empty at initialization. Phase 1 established the React + TypeScript + Vite frontend shell and FastAPI service. Phase 2 adds normalized PostgreSQL models, Alembic, signed-token authentication, admin provisioning, and department-scoped academic/timetable APIs. The visual style is a temporary foundation because the legacy repository URL and assets were not included; the original brand can be applied after those references are supplied. Neon credentials are not committed; set `DATABASE_URL` in `backend/.env` before applying migrations.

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

This checkpoint covers project foundation and backend architecture. Admin, Faculty and HOD panels, camera workflows, face recognition, engagement inference, and reports are later phases. No model training or performance claim is made here.
