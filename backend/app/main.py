from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware

from app.api.routes import router
from app.core.config import settings
from app.services.engagement_inference import start_engagement_service, stop_engagement_service


@asynccontextmanager
async def lifespan(_app: FastAPI):
    start_engagement_service()
    try:
        yield
    finally:
        stop_engagement_service()


app = FastAPI(title="VargDarpan API", version="2.0.0", lifespan=lifespan)
app.add_middleware(GZipMiddleware, minimum_size=500)
app.add_middleware(CORSMiddleware, allow_origins=settings.cors_origin_list, allow_credentials=True, allow_methods=["*"], allow_headers=["*"])
app.include_router(router)


@app.get("/api/health")
def health():
    return {"status": "ok", "service": "vargdarpan-api"}
