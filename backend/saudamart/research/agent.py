"""Bounded, server-executed tools for a cited procurement draft."""

import json
from dataclasses import asdict
from fractions import Fraction
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

from ..pricing import OfferTerms, quote_offer
from .providers import embed
from .sheets import CODE, SupplierOffer


class ResearchRequest(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    query: str = Field(min_length=2, max_length=140)
    product_code: str | None = Field(default=None, pattern=CODE)
    requested_packs: int = Field(strict=True, ge=1, le=1000000)
    budget_minor: int = Field(strict=True, ge=1, le=9999999999)
    objective: Literal["lowest_total", "lowest_unit_cost"] = "lowest_total"


def _tool(name, description):
    return {"type": "function", "function": {"name": name, "description": description,
            "parameters": {"type": "object", "properties": {}, "additionalProperties": False}}}


TOOLS = {
    "retrieve_offers": _tool("retrieve_offers", "Retrieve permitted supplier evidence for the requested product."),
    "compare_offers": _tool("compare_offers", "Compare exact product matches using stock, promotions and the delivered budget."),
    "prepare_draft": _tool("prepare_draft", "Prepare the cheapest qualifying draft for human review."),
    "request_clarification": _tool("request_clarification", "Ask the buyer to identify the exact product or add missing evidence."),
    "report_no_fit": _tool("report_no_fit", "Explain that no offer can satisfy the request."),
}


def compare_offers(rows, goal: ResearchRequest):
    results = []
    for row in rows:
        offer = SupplierOffer.model_validate(row)
        result = quote_offer(
            OfferTerms(offer.packs_per_carton, offer.carton_price_minor, offer.minimum_paid_cartons,
                       offer.buy_cartons, offer.free_cartons),
            requested_packs=goal.requested_packs, available_cartons=offer.available_cartons,
            delivery_minor=offer.delivery_minor, budget_minor=goal.budget_minor,
        )
        results.append({
            "sheet_id": row["sheet_id"], "sheet": row["sheet"], "source": offer.source,
            "revision": row["revision"], "product_code": offer.product_code, "supplier": offer.supplier,
            "order": {**asdict(result), "total_minor": result.total_minor} if result else None,
        })
    def rank(row):
        order = row["order"]
        if order is None:
            return (True, 0, 0, row["supplier"].casefold(), row["sheet_id"])
        total = order["total_minor"]
        cost = Fraction(total, order["packs_received"]) if goal.objective == "lowest_unit_cost" else total
        return (False, cost, total, row["supplier"].casefold(), row["sheet_id"])

    return sorted(results, key=rank)


async def run_agent(provider, goal: ResearchRequest, search):
    messages = [
        {"role": "system", "content": (
            "You orchestrate a supplier comparison. Use exactly one offered tool per turn. "
            "When evidence does not identify one exact product, request clarification. "
            "The user has already entered the product description, quantity and budget in the app. "
            "Tools use those server-side inputs, so start by calling retrieve_offers with {}. "
            "For an exact match compare all candidates before drafting. Only prepare a draft "
            "if comparison found a qualifying offer. Always use empty tool arguments."
        )},
        {"role": "user", "content": "Use my submitted procurement criteria from the application. Retrieve the supplier offers now."},
    ]
    rows = []
    candidates = []
    criteria = goal.model_dump()
    allowed = ("retrieve_offers",)
    trace = []
    for _ in range(3):
        call = await provider.next_call(messages, [TOOLS[name] for name in allowed])
        name = call["function"]["name"]
        if name not in allowed:
            raise ValueError("Agent selected an unavailable tool.")
        trace.append(name)
        if name == "retrieve_offers":
            vector = (await embed([goal.query], query=True))[0]
            rows = await search(vector, goal.product_code)
            if not goal.product_code:
                # A semantic match is a suggestion. A human confirms the canonical identity.
                candidates = list({row["product_code"]: row["product"] for row in reversed(rows)}.items())
                candidates.reverse()
            exact = bool(goal.product_code and rows)
            allowed = ("compare_offers",) if exact else ("request_clarification",)
            observation = {"exact_product_confirmed": bool(goal.product_code), "offer_count": len(rows)}
        elif name == "compare_offers":
            rows = compare_offers(rows, goal)
            fits = sum(row["order"] is not None for row in rows)
            allowed = ("prepare_draft",) if fits else ("report_no_fit",)
            observation = {"eligible_offers": fits, "can_prepare_draft": fits > 0}
        else:
            return {
                "criteria": criteria, "trace": trace, "offers": rows if "compare_offers" in trace else [],
                "candidates": [{"code": code, "product": product} for code, product in candidates],
                "outcome": name,
            }
        messages.extend([
            {"role": "assistant", "tool_calls": [call]},
            {"role": "tool", "tool_call_id": call["id"], "content": json.dumps(observation)},
        ])
    raise ValueError("Agent exceeded its tool limit.")
