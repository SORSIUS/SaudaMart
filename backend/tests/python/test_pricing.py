import pytest

from saudamart.pricing import OfferTerms, quote_offer


def test_lowest_delivered_payment_can_differ_from_lowest_pack_price():
    inputs = dict(requested_packs=100, available_cartons=20, delivery_minor=0, budget_minor=3_000_000)
    first = quote_offer(OfferTerms(12, 288_000), **inputs)
    second = quote_offer(OfferTerms(10, 260_000, buy_cartons=10, free_cartons=1), **inputs)
    assert (first.paid_cartons, first.packs_received, first.total_minor) == (9, 108, 2_592_000)
    assert (second.paid_cartons, second.packs_received, second.total_minor) == (10, 110, 2_600_000)
    assert first.total_minor < second.total_minor
    assert second.total_minor * first.packs_received < first.total_minor * second.packs_received


def test_minimum_promotion_stock_and_exact_delivered_budget():
    terms = OfferTerms(10, 100, minimum_paid_cartons=4, buy_cartons=2, free_cartons=1)
    inputs = dict(requested_packs=1, available_cartons=6, delivery_minor=20, budget_minor=420)
    quote = quote_offer(terms, **inputs)
    assert (quote.paid_cartons, quote.free_cartons, quote.total_minor) == (4, 2, 420)
    assert quote_offer(terms, **(inputs | {"available_cartons": 5})) is None
    assert quote_offer(terms, **(inputs | {"budget_minor": 419})) is None


@pytest.mark.parametrize("buy,free", [(1, 1), (2, 5), (10, 1)])
def test_promotion_boundaries_match_smallest_qualifying_order(buy, free):
    terms = OfferTerms(3, 100, buy_cartons=buy, free_cartons=free)
    for requested in range(1, 151):
        result = quote_offer(terms, requested_packs=requested, available_cartons=200,
                             delivery_minor=0, budget_minor=30_000)
        expected = next(paid for paid in range(1, 151) if (paid + paid // buy * free) * 3 >= requested)
        assert result.paid_cartons == expected


def test_rejects_incomplete_promotion_and_invalid_request():
    with pytest.raises(ValueError):
        OfferTerms(12, 100, buy_cartons=2)
    with pytest.raises(ValueError):
        quote_offer(OfferTerms(12, 100), requested_packs=0, available_cartons=2,
                    delivery_minor=0, budget_minor=300)
