"""Exact quantity and delivered-cost calculations for marketplace offers."""

from dataclasses import dataclass


@dataclass(frozen=True)
class OfferTerms:
    packs_per_carton: int
    carton_price_minor: int
    minimum_paid_cartons: int = 1
    buy_cartons: int = 0
    free_cartons: int = 0

    def __post_init__(self):
        if min(self.packs_per_carton, self.carton_price_minor, self.minimum_paid_cartons) < 1:
            raise ValueError("Pack count, carton price and order minimum must be positive.")
        if min(self.buy_cartons, self.free_cartons) < 0 or bool(self.buy_cartons) != bool(self.free_cartons):
            raise ValueError("A promotion requires both paid and free carton counts.")


@dataclass(frozen=True)
class DeliveredOffer:
    paid_cartons: int
    free_cartons: int
    packs_received: int
    goods_minor: int
    delivery_minor: int

    @property
    def total_minor(self) -> int:
        return self.goods_minor + self.delivery_minor


def quote_offer(
    terms: OfferTerms,
    *,
    requested_packs: int,
    available_cartons: int,
    delivery_minor: int,
    budget_minor: int,
) -> DeliveredOffer | None:
    """Find the cheapest qualifying whole-carton order for one eligible offer.

    Stock covers both paid and promotional cartons. An offer that cannot meet
    the quantity, stock or delivered budget constraints returns None.
    """
    if requested_packs < 1 or min(available_cartons, delivery_minor, budget_minor) < 0:
        raise ValueError("Requested packs must be positive and limits cannot be negative.")
    cartons_needed = (requested_packs + terms.packs_per_carton - 1) // terms.packs_per_carton
    paid = cartons_needed
    if terms.buy_cartons:
        cycles, remainder = divmod(cartons_needed, terms.buy_cartons + terms.free_cartons)
        paid = cycles * terms.buy_cartons + min(remainder, terms.buy_cartons)
    paid = max(paid, terms.minimum_paid_cartons)
    free = (paid // terms.buy_cartons) * terms.free_cartons if terms.buy_cartons else 0
    cartons = paid + free
    goods = paid * terms.carton_price_minor
    if cartons > available_cartons or goods + delivery_minor > budget_minor:
        return None
    return DeliveredOffer(paid, free, cartons * terms.packs_per_carton, goods, delivery_minor)
