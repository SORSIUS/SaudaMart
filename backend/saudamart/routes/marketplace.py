from collections.abc import AsyncIterator
from datetime import datetime
from typing import Annotated, Literal
from uuid import UUID

import httpx
from fastapi import APIRouter, Depends, HTTPException, Request, Response
from fastapi.exceptions import ResponseValidationError
from fastapi.routing import APIRoute
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pydantic import BaseModel, ConfigDict, Field, model_validator

from ..pricing import DeliveredOffer, OfferTerms, quote_offer


class MarketplaceRoute(APIRoute):
    def get_route_handler(self):
        handle = super().get_route_handler()

        async def route(request: Request) -> Response:
            try:
                response = await handle(request)
            except ResponseValidationError as error:
                raise HTTPException(502, "Marketplace data is temporarily unavailable.") from error
            if request.method == "GET":
                response.headers["Cache-Control"] = "no-store"
            return response

        return route


router = APIRouter(prefix="/v1/marketplace", tags=["marketplace"], route_class=MarketplaceRoute)
bearer = HTTPBearer()
StaffRole = Literal["purchaser", "approver", "stock_clerk", "catalog_manager", "fulfillment_clerk"]
Capability = Literal["buy_trade", "sell"]


class Input(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)


class BusinessInput(Input):
    creation_key: UUID
    legal_name: str = Field(min_length=1, max_length=150)
    public_name: str = Field(min_length=1, max_length=100)


class LocationInput(Input):
    label: str = Field(min_length=1, max_length=100)
    dispatch_area: str = Field(min_length=1, max_length=120)


class StaffInviteInput(Input):
    email: str = Field(max_length=254, pattern=r"^[^\s@]+@[^\s@]+\.[^\s@]+$")
    role: StaffRole


class InviteCodeInput(Input):
    code: UUID


class CapabilityInput(Input):
    capability: Capability


class DecisionInput(Input):
    decision: Literal["approved", "rejected"]
    reason: str = Field(min_length=1, max_length=1000)


class ResourceId(BaseModel):
    id: UUID


class AcceptedInvite(BaseModel):
    membership_id: UUID


class InviteResult(ResourceId):
    code: UUID
    expires_at: datetime


class Location(BaseModel):
    id: UUID
    label: str
    dispatch_area: str


class Workspace(BaseModel):
    id: UUID
    public_name: str
    membership_id: UUID
    roles: list[StaffRole | Literal["owner"]]
    locations: list[Location]
    capabilities: dict[Capability, Literal["pending", "approved", "rejected", "suspended"]]


class AccountSession(BaseModel):
    user_id: UUID
    display_name: str
    businesses: list[Workspace]
    can_review: bool = False


class TeamMember(ResourceId):
    display_name: str
    roles: list[StaffRole | Literal["owner"]]
    location_ids: list[UUID]


class PendingInvite(ResourceId):
    email: str
    role: StaffRole
    expires_at: datetime


class Team(BaseModel):
    members: list[TeamMember]
    invites: list[PendingInvite]


class CatalogDraftInput(Input):
    canonical_code: str = Field(min_length=1, max_length=80)
    merchant_code: str = Field(min_length=1, max_length=80)


class CatalogDraft(ResourceId):
    canonical_code: str
    merchant_code: str
    name: str
    pack_amount: str


class BulkTerms(Input):
    packs_per_carton: int = Field(ge=1, le=10000)
    carton_price_minor: int = Field(ge=1, le=999999999999)
    minimum_paid_cartons: int = Field(ge=1, le=10000)
    buy_cartons: int = Field(ge=0, le=10000)
    free_cartons: int = Field(ge=0, le=10000)

    @model_validator(mode="after")
    def complete_promotion(self):
        if bool(self.buy_cartons) != bool(self.free_cartons):
            raise ValueError("Enter both promotion quantities, or set both to zero.")
        return self


class SaveBulkTerms(BulkTerms):
    expected_version: int = Field(ge=0, le=2147483647)


class SavedBulkTerms(BulkTerms):
    version_no: int


class BulkEstimate(Input):
    requested_packs: int = Field(ge=1, le=1000000000)
    available_cartons: int = Field(ge=0, le=1000000000)
    delivery_minor: int = Field(ge=0, le=999999999999)
    budget_minor: int = Field(ge=0, le=999999999999)


class EstimateResult(BaseModel):
    order: DeliveredOffer | None
    total_minor: int | None


class VerificationCase(ResourceId):
    business_id: UUID
    legal_name: str
    public_name: str
    capability: Capability
    submitted_at: datetime


class MarketplaceSession:
    """Use the caller's Supabase session for every marketplace RPC."""

    def __init__(self, http: httpx.AsyncClient, base_url: str, key: str, token: str):
        self.http = http
        self.endpoint = f"{base_url.rstrip('/')}/rest/v1/rpc"
        self.headers = {"apikey": key, "Authorization": f"Bearer {token}"}

    async def call(self, command: str, **arguments):
        try:
            response = await self.http.post(
                f"{self.endpoint}/marketplace_{command}", headers=self.headers, json=arguments
            )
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
) -> AsyncIterator[MarketplaceSession]:
    settings = request.app.state.settings
    if not (settings.supabase_url and settings.supabase_key):
        raise HTTPException(503, "The marketplace database is not configured.")
    async with httpx.AsyncClient(timeout=15, transport=request.app.state.transport) as http:
        yield MarketplaceSession(http, settings.supabase_url, settings.supabase_key, credentials.credentials)


Session = Annotated[MarketplaceSession, Depends(marketplace_session)]


@router.get("/me", response_model=AccountSession)
async def me(session: Session):
    return await session.call("me")


@router.post("/businesses", status_code=201, response_model=ResourceId)
async def create_business(body: BusinessInput, session: Session):
    return {"id": await session.call(
        "create_business", p_creation_key=str(body.creation_key),
        p_legal_name=body.legal_name, p_public_name=body.public_name,
    )}


@router.post("/businesses/{business_id}/locations", status_code=201, response_model=ResourceId)
async def create_location(business_id: UUID, body: LocationInput, session: Session):
    return {"id": await session.call(
        "create_location", p_business=str(business_id), p_label=body.label, p_dispatch_area=body.dispatch_area,
    )}


@router.get("/businesses/{business_id}/locations/{location_id}/catalog", response_model=list[CatalogDraft])
async def catalog_drafts(business_id: UUID, location_id: UUID, session: Session):
    return await session.call("catalog_drafts", p_business=str(business_id), p_location=str(location_id))


@router.post("/businesses/{business_id}/locations/{location_id}/catalog", status_code=201, response_model=ResourceId)
async def create_catalog_draft(business_id: UUID, location_id: UUID, body: CatalogDraftInput, session: Session):
    return {"id": await session.call(
        "create_catalog_draft", p_business=str(business_id), p_location=str(location_id),
        p_canonical_code=body.canonical_code, p_merchant_code=body.merchant_code,
    )}


OFFER = "/businesses/{business_id}/locations/{location_id}/catalog/{listing_id}/bulk-terms"


@router.get(OFFER, response_model=SavedBulkTerms | None)
async def offer_terms(business_id: UUID, location_id: UUID, listing_id: UUID, session: Session):
    return await session.call("offer_terms", p_business=str(business_id), p_location=str(location_id),
                              p_listing=str(listing_id))


@router.put(OFFER, response_model=SavedBulkTerms)
async def save_offer_terms(business_id: UUID, location_id: UUID, listing_id: UUID,
                           body: SaveBulkTerms, session: Session):
    return await session.call(
        "save_offer_terms", p_business=str(business_id), p_location=str(location_id), p_listing=str(listing_id),
        **{f"p_{key}": value for key, value in body.model_dump().items()},
    )


@router.post(OFFER + "/estimate", response_model=EstimateResult)
async def offer_estimate(business_id: UUID, location_id: UUID, listing_id: UUID, body: BulkEstimate, session: Session):
    data = await offer_terms(business_id, location_id, listing_id, session)
    if data is None:
        raise HTTPException(409, "Save bulk terms before calculating an estimate.")
    try:
        saved = SavedBulkTerms.model_validate(data)
    except ValueError as error:
        raise HTTPException(502, "Marketplace data is temporarily unavailable.") from error
    terms = OfferTerms(**saved.model_dump(exclude={"version_no"}))
    order = quote_offer(terms, **body.model_dump())
    return EstimateResult(order=order, total_minor=order.total_minor if order else None)


@router.get("/businesses/{business_id}/team", response_model=Team)
async def team(business_id: UUID, session: Session):
    return await session.call("team", p_business=str(business_id))


@router.post("/businesses/{business_id}/invites", status_code=201, response_model=InviteResult)
async def invite_staff(business_id: UUID, body: StaffInviteInput, response: Response, session: Session):
    response.headers["Cache-Control"] = "no-store"
    return await session.call("invite_staff", p_business=str(business_id), p_email=body.email, p_role=body.role)


@router.post("/invites/accept", response_model=AcceptedInvite)
async def accept_invite(body: InviteCodeInput, session: Session):
    return {"membership_id": await session.call("accept_invite", p_code=str(body.code))}


@router.delete("/businesses/{business_id}/invites/{invite_id}", status_code=204)
async def revoke_invite(business_id: UUID, invite_id: UUID, session: Session):
    await session.call("revoke_invite", p_business=str(business_id), p_invite=str(invite_id))


@router.put("/businesses/{business_id}/members/{member_id}/locations/{location_id}", status_code=204)
async def grant_location(business_id: UUID, member_id: UUID, location_id: UUID, session: Session):
    await session.call(
        "grant_location", p_business=str(business_id), p_member=str(member_id), p_location=str(location_id),
    )


@router.delete("/businesses/{business_id}/members/{member_id}", status_code=204)
async def revoke_member(business_id: UUID, member_id: UUID, session: Session):
    await session.call("revoke_member", p_business=str(business_id), p_member=str(member_id))


@router.post("/businesses/{business_id}/verifications", status_code=201, response_model=ResourceId)
async def submit_verification(business_id: UUID, body: CapabilityInput, session: Session):
    return {"id": await session.call(
        "submit_verification", p_business=str(business_id), p_capability=body.capability,
    )}


@router.get("/review/verifications", response_model=list[VerificationCase])
async def assigned_verifications(session: Session):
    return await session.call("assigned_verifications")


@router.put("/review/verifications/{case_id}", status_code=204)
async def decide_verification(case_id: UUID, body: DecisionInput, session: Session):
    await session.call(
        "decide_verification", p_case=str(case_id), p_decision=body.decision, p_reason=body.reason,
    )
