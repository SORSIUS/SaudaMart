from contextlib import asynccontextmanager

import httpx
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from .routes.health import health
from .routes.marketplace import router as marketplace_router
from .routes.send_auth_email import send_auth_email
from .Settings import Settings


def create_app(
    settings: Settings | None = None,
    transport: httpx.AsyncBaseTransport | None = None,
) -> FastAPI:
    @asynccontextmanager
    async def lifespan(app: FastAPI):
        async with httpx.AsyncClient(timeout=15, transport=transport) as http:
            app.state.marketplace_http = http
            yield

    app = FastAPI(title="SaudaMart", lifespan=lifespan)
    app.state.settings = settings or Settings()
    app.add_middleware(
        CORSMiddleware,
        allow_origins=[origin.strip() for origin in app.state.settings.origins.split(",") if origin.strip()],
        allow_methods=["GET", "POST", "PUT", "DELETE"],
        allow_headers=["Authorization", "Content-Type"],
    )
    app.get("/health")(health)

    app.post("/v1/auth/email-hook")(send_auth_email)
    app.include_router(marketplace_router)
    return app
