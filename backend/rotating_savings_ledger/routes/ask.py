import httpx
from typing import Annotated

from fastapi import Depends, HTTPException, Request
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from ..agent.AskRequest import AskRequest
from ..agent.LedgerAgent import LedgerAgent
from ..clients.GroqChat import GroqChat
from ..clients.SupabaseLedger import SupabaseLedger


bearer = HTTPBearer()


async def ask(
    request: Request,
    body: AskRequest,
    credentials: Annotated[HTTPAuthorizationCredentials, Depends(bearer)],
):
    settings = request.app.state.settings
    if not (settings.supabase_url and settings.supabase_key and settings.groq_key):
        raise HTTPException(503, "The ledger assistant has not been configured.")
    async with httpx.AsyncClient(timeout=15, transport=request.app.state.transport) as http:
        try:
            ledger = SupabaseLedger(http, settings.supabase_url, settings.supabase_key)
            summary = await ledger.read_summary(credentials.credentials, str(body.scheme_id))
            agent = LedgerAgent(GroqChat(http, settings.groq_key, settings.model))
            return {"answer": await agent.answer(body.question.strip(), summary)}
        except httpx.HTTPStatusError as error:
            if error.response.status_code == 429:
                raise HTTPException(429, "The assistant is busy. Try again shortly.") from error
            raise HTTPException(502, "The ledger assistant is temporarily unavailable.") from error
        except (httpx.RequestError, ValueError, KeyError, TypeError, IndexError) as error:
            raise HTTPException(502, "The ledger assistant is temporarily unavailable.") from error
