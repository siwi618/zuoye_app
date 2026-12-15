from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import get_settings
from app.ratelimit import NetworkLimitMiddleware
from app.routers import (
    ads,
    booking,
    cas,
    connect,
    feedback,
    forum,
    guide,
    health,
    literature,
    me,
    media,
    moderation,
    requests,
    rootreef,
    suggestions,
)


def create_app() -> FastAPI:
    settings = get_settings()
    app = FastAPI(
        title="Coral Study API",
        version="0.1.0",
        description="Backend for the Coral Study peer homework-help platform",
    )

    # Added first so it runs inside CORS: a 429 still carries the CORS headers the browser needs
    # to read it.
    app.add_middleware(NetworkLimitMiddleware)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    app.include_router(health.router)
    app.include_router(ads.router)
    app.include_router(me.router)
    app.include_router(requests.router)
    app.include_router(feedback.router)
    app.include_router(forum.router)
    app.include_router(literature.router)
    app.include_router(guide.router)
    app.include_router(cas.router)
    app.include_router(booking.router)
    app.include_router(suggestions.router)
    app.include_router(media.router)
    app.include_router(moderation.router)
    app.include_router(moderation.internal_router)
    app.include_router(connect.router)
    app.include_router(rootreef.router)

    return app


app = create_app()
