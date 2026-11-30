import httpx
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from .routes.ask import ask
from .routes.health import health
from .Settings import Settings


def create_app(settings: Settings | None = None, transport: httpx.AsyncBaseTransport | None = None):
    app = FastAPI(title="Rotating-Savings-Ledger")
    app.state.settings = settings or Settings()
    app.state.transport = transport
    app.add_middleware(
        CORSMiddleware,
        allow_origins=[origin.strip() for origin in app.state.settings.origins.split(",") if origin.strip()],
        allow_methods=["POST"],
        allow_headers=["Authorization", "Content-Type"],
    )
    app.get("/health")(health)

    app.post("/v1/assistant")(ask)
    return app
