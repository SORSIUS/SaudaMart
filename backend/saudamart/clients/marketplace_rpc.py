from typing import Annotated

import httpx
from fastapi import Depends, HTTPException, Request
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

bearer = HTTPBearer()


class MarketplaceSession:
    """Use the caller's Supabase session for every marketplace RPC."""

    def __init__(self, http: httpx.AsyncClient, base_url: str, key: str, token: str):
        self.http = http
        self.endpoint = f"{base_url.rstrip('/')}/rest/v1/rpc"
        self.headers = {"apikey": key, "Authorization": f"Bearer {token}"}

    async def call(self, command: str, **arguments):
        try:
            # Request headers belong to this caller, independently of the shared connection pool.
            request = httpx.Request(
                "POST", f"{self.endpoint}/marketplace_{command}", headers=self.headers, json=arguments,
            )
            response = await self.http.send(request)
        except httpx.RequestError as error:
            raise HTTPException(502, "Marketplace data is temporarily unavailable.") from error

        if response.status_code == 401:
            raise HTTPException(401, "Sign in again.", headers={"WWW-Authenticate": "Bearer"})
        if response.status_code == 403:
            raise HTTPException(403, "This action requires a verified account and the matching role.")
        if response.status_code == 409:
            raise HTTPException(409, "This request conflicts with the current marketplace state.")
        if response.status_code == 429:
            raise HTTPException(429, "The marketplace is busy. Try again shortly.")
        try:
            data = response.json() if response.content else None
        except ValueError as error:
            raise HTTPException(502, "Marketplace data is temporarily unavailable.") from error
        if response.is_success:
            return data
        code = data.get("code") if isinstance(data, dict) else None
        if response.status_code == 404 and code == "PT404":
            raise HTTPException(404, "The requested resource is unavailable.")
        if code == "22023":
            raise HTTPException(422, "Marketplace input is invalid.")
        if code == "PGRST202":
            raise HTTPException(503, "Marketplace database commands are unavailable.")
        if code in ("40P01", "40001"):
            raise HTTPException(503, "Marketplace data changed. Retry the request.")
        raise HTTPException(502, "Marketplace data is temporarily unavailable.")


async def marketplace_session(
    request: Request,
    credentials: Annotated[HTTPAuthorizationCredentials, Depends(bearer)],
) -> MarketplaceSession:
    settings = request.app.state.settings
    if not (settings.supabase_url and settings.supabase_key):
        raise HTTPException(503, "The marketplace database is not configured.")
    return MarketplaceSession(
        request.app.state.marketplace_http, settings.supabase_url, settings.supabase_key, credentials.credentials,
    )


Session = Annotated[MarketplaceSession, Depends(marketplace_session)]
