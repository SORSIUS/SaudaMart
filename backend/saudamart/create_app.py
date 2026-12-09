import asyncio
from contextlib import asynccontextmanager

import httpx
from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from fastapi.middleware.cors import CORSMiddleware

from .request_security import RequestSecurityMiddleware
from .routes.health import health
from .routes.marketplace import router as marketplace_router
from .routes.send_auth_email import send_auth_email
from .Settings import Settings


def create_app(
    settings: Settings | None = None,
    transport: httpx.AsyncBaseTransport | None = None,
    research_transport: httpx.AsyncBaseTransport | None = None,
) -> FastAPI:
    @asynccontextmanager
    async def lifespan(app: FastAPI):
        async with (
            httpx.AsyncClient(timeout=15, transport=transport) as http,
            httpx.AsyncClient(timeout=14, transport=research_transport) as research_http,
        ):
            app.state.marketplace_http = http
            app.state.research_http = research_http
            app.state.research_slots = asyncio.Semaphore(2)
            yield

    app = FastAPI(title="SaudaMart", lifespan=lifespan)
    app.state.settings = settings or Settings()
    app.add_middleware(RequestSecurityMiddleware)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=[origin.strip() for origin in app.state.settings.origins.split(",") if origin.strip()],
        allow_methods=["GET", "POST", "PUT", "DELETE"],
        allow_headers=["Authorization", "Content-Type"],
    )
    @app.exception_handler(RequestValidationError)
    async def invalid_request(_request: Request, _error: RequestValidationError):
        # Pydantic's stock error response includes submitted values.
        return JSONResponse({"detail": "Request fields are invalid."}, status_code=422)

    app.get("/health")(health)

    app.post("/v1/auth/email-hook")(send_auth_email)
    app.include_router(marketplace_router)
    return app
