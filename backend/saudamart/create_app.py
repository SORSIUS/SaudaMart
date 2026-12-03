import httpx
from collections.abc import Callable
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from .routes.ask import ask
from .GuideIndex import GuideIndex
from .routes.health import health
from .routes.marketplace import router as marketplace_router
from .routes.send_auth_email import send_auth_email
from .Settings import Settings


def create_app(
    settings: Settings | None = None,
    transport: httpx.AsyncBaseTransport | None = None,
    guide_search: Callable[[str], list[dict]] | None = None,
):
    app = FastAPI(title="SaudaMart")
    app.state.settings = settings or Settings()
    app.state.transport = transport
    app.state.guide = GuideIndex(app.state.settings.guide_index, app.state.settings.model_cache)
    app.state.guide_search = guide_search
    app.add_middleware(
        CORSMiddleware,
        allow_origins=[origin.strip() for origin in app.state.settings.origins.split(",") if origin.strip()],
        allow_methods=["GET", "POST", "PUT", "DELETE"],
        allow_headers=["Authorization", "Content-Type"],
    )
    app.get("/health")(health)

    app.post("/v1/assistant")(ask)
    app.post("/v1/auth/email-hook")(send_auth_email)
    app.include_router(marketplace_router)
    return app
