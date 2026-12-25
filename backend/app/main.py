from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from .config import get_settings
from .database import init_db
from .routers import call_companion, memories, system, voice_bridge, voice_profiles


@asynccontextmanager
async def lifespan(_app: FastAPI):
    settings = get_settings()
    settings.ensure_directories()
    init_db(settings.db_path)
    yield


def create_app() -> FastAPI:
    settings = get_settings()
    app = FastAPI(
        title="Smritiya AI Backend",
        description="Family memory vault, multilingual voice bridge, and call companion powered by Sarvam AI.",
        version="0.1.0",
        lifespan=lifespan,
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    app.include_router(system.router)
    app.include_router(memories.router)
    app.include_router(voice_profiles.router)
    app.include_router(voice_bridge.router)
    app.include_router(call_companion.router)
    return app


app = create_app()
