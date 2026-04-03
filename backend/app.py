from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from backend.config import get_settings
from backend.routers import auth, documents, health, jobs, upload


def create_app() -> FastAPI:
    settings = get_settings()

    app = FastAPI(
        title="DocOrganizer API",
        version=settings.app_version,
        docs_url="/api/docs",
        openapi_url="/api/openapi.json",
    )

    # CORS — allow frontend dev server and configured origins
    origins = [o.strip() for o in settings.cors_origins.split(",")]
    app.add_middleware(
        CORSMiddleware,
        allow_origins=origins,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    # Mount routers
    app.include_router(health.router)
    app.include_router(auth.router)
    app.include_router(documents.router)
    app.include_router(jobs.router)
    app.include_router(upload.router)

    @app.get("/")
    async def root():
        return {"message": "DocOrganizer API"}

    return app


app = create_app()
