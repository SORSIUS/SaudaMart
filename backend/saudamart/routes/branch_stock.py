from datetime import datetime
from uuid import UUID

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, ConfigDict, Field

from ..clients.marketplace_rpc import Session
from .private_route import MarketplaceRoute

router = APIRouter(route_class=MarketplaceRoute)
BRANCH = "/businesses/{business_id}/locations/{location_id}/stock"


class StockAdjustment(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    operation_id: UUID
    delta_packs: int = Field(strict=True, ge=-1000000000, le=1000000000)
    reason: str = Field(min_length=1, max_length=200)


class BranchStockItem(BaseModel):
    id: UUID
    name: str
    pack_amount: str
    merchant_code: str
    available_packs: int | None


class StockMovement(BaseModel):
    id: UUID
    delta_packs: int
    balance_after: int
    reason: str
    recorded_at: datetime


class StockHistory(BaseModel):
    available_packs: int | None
    movements: list[StockMovement]


@router.get(BRANCH, response_model=list[BranchStockItem])
async def branch_stock(business_id: UUID, location_id: UUID, session: Session):
    return await session.call("branch_stock", p_business=str(business_id), p_location=str(location_id))


@router.get(BRANCH + "/{listing_id}", response_model=StockHistory)
async def stock_history(business_id: UUID, location_id: UUID, listing_id: UUID, session: Session):
    return await session.call("stock_history", p_business=str(business_id), p_location=str(location_id),
                              p_listing=str(listing_id))


@router.post(BRANCH + "/{listing_id}", response_model=StockHistory)
async def adjust_branch_stock(
    business_id: UUID, location_id: UUID, listing_id: UUID, body: StockAdjustment, session: Session,
):
    if body.delta_packs == 0:
        raise HTTPException(422, "Stock adjustment must change the balance.")
    return await session.call(
        "adjust_branch_stock", p_business=str(business_id), p_location=str(location_id),
        p_listing=str(listing_id), p_operation=str(body.operation_id),
        p_delta_packs=body.delta_packs, p_reason=body.reason,
    )
