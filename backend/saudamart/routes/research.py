import asyncio
import csv
import hashlib
import hmac
import json
import logging
from time import monotonic
from typing import Literal
from uuid import UUID

import httpx
from fastapi import APIRouter, HTTPException, Query, Request
from pydantic import AwareDatetime, BaseModel, ConfigDict, Field
from pypdf.errors import PyPdfError
from starlette.concurrency import run_in_threadpool

from ..clients.marketplace_rpc import Session
from ..research.agent import ResearchRequest, run_agent
from ..research.providers import GroqTools, embed
from ..research.sheets import MAX_FILE, parse_sheet
from .private_route import MarketplaceRoute

router = APIRouter(prefix="/businesses/{business_id}/research", route_class=MarketplaceRoute)
admin_router = APIRouter(prefix="/research-admin", route_class=MarketplaceRoute)
log = logging.getLogger(__name__)


class PlanChange(BaseModel):
    model_config = ConfigDict(extra="forbid")
    pro_days: int = Field(strict=True, ge=0, le=365)


@admin_router.get("")
async def list_plans(session: Session, search: str = Query(default="", max_length=100)):
    return await session.call("research_admin", p_search=search)


@admin_router.put("/{business_id}", status_code=204)
async def change_plan(business_id: UUID, body: PlanChange, session: Session):
    await session.call("research_set_plan", p_business=str(business_id), p_pro_days=body.pro_days)


class PromoRedemption(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    code: str = Field(min_length=1, max_length=64)


SubscriptionSource = Literal["operator", "promotion"]


class SubscriptionEvent(BaseModel):
    id: int
    kind: Literal["existing_grant", "activated", "extended", "cancellation_requested"]
    source: SubscriptionSource
    recorded_at: AwareDatetime
    starts_at: AwareDatetime | None
    ends_at: AwareDatetime


class SubscriptionSnapshot(BaseModel):
    status: Literal["active", "expired", "free"]
    source: SubscriptionSource | None
    starts_at: AwareDatetime | None
    ends_at: AwareDatetime | None
    as_of: AwareDatetime
    remaining_days: int = Field(ge=0)
    renewal: Literal["none", "cancelled"]
    history: list[SubscriptionEvent]


@router.post("/subscription/redeem", response_model=SubscriptionSnapshot)
async def redeem_subscription(business_id: UUID, body: PromoRedemption, session: Session):
    result = await session.call("research_redeem", p_business=str(business_id), p_code=body.code)
    outcome = result.get("outcome") if isinstance(result, dict) else None
    if outcome == "activated":
        return result.get("subscription")
    if outcome == "rate_limited":
        raise HTTPException(429, "Too many redemption attempts. Try again in 15 minutes.")
    if outcome in ("already_redeemed", "already_pro"):
        raise HTTPException(409, "This promotion cannot be applied to the workspace.")
    if outcome == "invalid":
        raise HTTPException(422, "The promotional code is unavailable.")
    raise HTTPException(502, "Subscription data is temporarily unavailable.")


@router.put("/subscription/cancel-renewal", response_model=SubscriptionSnapshot)
async def cancel_subscription_renewal(business_id: UUID, session: Session):
    return await session.call("research_cancel_renewal", p_business=str(business_id))


class SheetUpload(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    name: str = Field(pattern=r"^[\w][\w .()-]{0,115}\.(?i:csv|pdf)$", max_length=120)
    payload: str = Field(min_length=4, max_length=((MAX_FILE + 2) // 3) * 4)


def _signed(key, business_id, run_id, result):
    data = json.dumps(result, sort_keys=True, separators=(",", ":"), ensure_ascii=True, allow_nan=False)
    content = f"{business_id}/{run_id}/{data}".encode()
    return hmac.new(key.encode(), content, hashlib.sha256).hexdigest()


def _trusted(key, business_id, run):
    envelope = run.get("result")
    if not isinstance(envelope, dict):
        return False
    signature, data = envelope.get("signature"), envelope.get("data")
    return (isinstance(signature, str) and signature.isascii() and isinstance(data, dict)
            and hmac.compare_digest(signature, _signed(key, business_id, run["id"], data)))


@router.get("")
async def workspace(business_id: UUID, request: Request, session: Session):
    settings = request.app.state.settings
    snapshot = await session.call("research_workspace", p_business=str(business_id))
    key = settings.research_signing_key
    snapshot["configured"] = bool(settings.groq_api_key and len(key) >= 32)
    snapshot["drafts"] = [
        {**draft, "result": draft["result"]["data"]} for draft in snapshot["drafts"]
        if len(key) >= 32 and _trusted(key, business_id, draft)
    ]
    return snapshot


@router.post("/sheets", status_code=201)
async def import_sheet(business_id: UUID, body: SheetUpload, request: Request, session: Session):
    business = str(business_id)
    # Verify tenant role and consume an import reservation before processing untrusted files.
    reservation = await session.call("research_reserve", p_business=business, p_kind="import")
    async with request.app.state.research_slots:
        try:
            offers = await run_in_threadpool(parse_sheet, body.name, body.payload)
        except (ValueError, csv.Error, PyPdfError, RecursionError) as error:
            raise HTTPException(422, "Use the supplier sheet template with valid offers.") from error
        try:
            vectors = await embed([offer.embedding_text() for offer in offers])
        except Exception as error:
            log.warning("Supplier embedding unavailable: %s", type(error).__name__)
            raise HTTPException(503, "Supplier indexing is temporarily unavailable.") from error
    sheet = await session.call("research_import", p_business=business, p_reservation=reservation, p_name=body.name,
                               p_offers=[offer.model_dump() for offer in offers], p_embeddings=vectors)
    return {"id": sheet, "offers": len(offers)}


@router.delete("/sheets/{sheet_id}", status_code=204)
async def remove_sheet(business_id: UUID, sheet_id: UUID, session: Session):
    await session.call("research_delete", p_business=str(business_id), p_sheet=str(sheet_id))


@router.post("/runs", status_code=201)
async def compare(business_id: UUID, body: ResearchRequest, request: Request, session: Session):
    settings = request.app.state.settings
    if not settings.groq_api_key or len(settings.research_signing_key) < 32:
        raise HTTPException(503, "Configure the research provider and signing key.")
    business = str(business_id)
    run = await session.call("research_reserve_for_goal", p_business=business, p_objective=body.objective)
    provider = GroqTools(request.app.state.research_http, settings.groq_api_key, settings.groq_model)

    async def search(vector, code):
        return await session.call("research_find", p_business=business, p_run=run, p_vector=vector, p_code=code)

    started = monotonic()
    try:
        async with asyncio.timeout(45), request.app.state.research_slots:
            result = await run_agent(provider, body, search)
        result["usage"] = {**provider.usage, "embedding_queries": 1, "duration_ms": round((monotonic() - started) * 1000)}
        status = "draft" if result["outcome"] == "prepare_draft" else "no_match"
        envelope = {"data": result, "signature": _signed(settings.research_signing_key, business_id, run, result)}
        await session.call("research_finish", p_business=business, p_run=run, p_status=status, p_result=envelope)
        return {"id": run, "status": status, "result": result}
    except Exception as error:
        try:
            await session.call("research_finish", p_business=business, p_run=run, p_status="failed", p_result=None)
        except HTTPException:
            log.warning("Unable to close a supplier research run.")
        if isinstance(error, HTTPException):
            raise
        log.warning("Supplier research unsuccessful: %s", type(error).__name__)
        if isinstance(error, httpx.HTTPStatusError) and error.response.status_code == 429:
            raise HTTPException(429, "The model provider is busy. Try again later.") from error
        raise HTTPException(502, "Supplier research could not complete.") from error


@router.put("/runs/{run_id}/approval", status_code=204)
async def approve(business_id: UUID, run_id: UUID, request: Request, session: Session):
    key = request.app.state.settings.research_signing_key
    snapshot = await session.call("research_workspace", p_business=str(business_id))
    run = next((item for item in snapshot["drafts"] if item["id"] == str(run_id)), None)
    if not run or len(key) < 32 or not _trusted(key, business_id, run):
        raise HTTPException(409, "Draft is unavailable.")
    await session.call("research_approve", p_business=str(business_id), p_run=str(run_id))
