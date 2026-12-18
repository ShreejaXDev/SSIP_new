# VargDarpan 2.0

Fresh implementation of the VargDarpan classroom attendance and academic analytics platform.

## Repository status

This repository was empty at initialization. This first checkpoint establishes the React + TypeScript + Vite frontend shell and a runnable FastAPI health service. The visual style is a temporary foundation because the legacy repository URL and assets were not included; the original brand can be applied after those references are supplied.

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

The Admin, Faculty and HOD panels, backend architecture, camera workflows, face recognition, engagement inference, and reports are later phases. No model training or performance claim is made here.
