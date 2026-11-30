from typing import Annotated

import httpx
from fastapi import Depends, FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from .agent.AskRequest import AskRequest
from .routes.ask import ask
from .routes.health import health
from .Settings import Settings

bearer = HTTPBearer()


def create_app(settings: Settings | None = None, transport: httpx.AsyncBaseTransport | None = None):
    app = FastAPI(title="Scheme Hisaab")
    app.state.settings = settings or Settings()
    app.state.transport = transport
    app.add_middleware(
        CORSMiddleware,
        allow_origins=[origin.strip() for origin in app.state.settings.origins.split(",") if origin.strip()],
        allow_methods=["POST"],
        allow_headers=["Authorization", "Content-Type"],
    )
    app.get("/health")(health)

    @app.post("/v1/assistant")
    async def assistant(request: Request, body: AskRequest, credentials: Annotated[HTTPAuthorizationCredentials, Depends(bearer)]):
        return await ask(request, body, credentials)

    return app
