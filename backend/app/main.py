from contextlib import asynccontextmanager
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from .config import get_settings
from .database import PersistentDatabaseNotConfigured, init_db
from .routers import (
    call_companion,
    companions,
    conversations,
    journals,
    legacy,
    memories,
    models_languages,
    system,
    timeline_family,
    voice_bridge,
    voice_profiles,
)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    settings = get_settings()
    settings.ensure_directories()
    init_db(settings.db_path if not settings.is_postgres else None)
    yield


def create_app() -> FastAPI:
    settings = get_settings()
    app = FastAPI(
        title="Smritiya AI Platform",
        description="Multi-person AI family memory archive and real-time voice companion platform powered by Sarvam AI.",
        version="0.2.0",
        lifespan=lifespan,
    )

    @app.exception_handler(PersistentDatabaseNotConfigured)
    async def _db_unconfigured_handler(_request: Request, exc: PersistentDatabaseNotConfigured):
        return JSONResponse(
            status_code=503,
            content={"detail": str(exc)},
        )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    app.include_router(system.router)
    app.include_router(companions.router)
    app.include_router(memories.router)
    app.include_router(voice_profiles.router)
    app.include_router(voice_bridge.router)
    app.include_router(call_companion.router)
    app.include_router(conversations.router)
    app.include_router(legacy.router)
    app.include_router(timeline_family.router)
    app.include_router(journals.router)
    app.include_router(models_languages.router)
    return app


app = create_app()
