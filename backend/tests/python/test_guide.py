from pathlib import Path

import pytest

from rotating_savings_ledger.GuideIndex import GuideIndex, GuideUnavailable
from rotating_savings_ledger.agent.round_review import review_round


class FixtureEmbeddings:
    def passage_embed(self, passages):
        for passage in passages:
            yield [1, 0] if passage.startswith("Correcting") else [0, 1]

    def query_embed(self, query):
        yield [1, 0] if query == "undo" else [-1, -1]


def test_persisted_vector_store_returns_only_relevant_source(tmp_path: Path):
    path = tmp_path / "guide with spaces.sqlite"
    index = GuideIndex(path, tmp_path)
    index._embedding = FixtureEmbeddings()
    with pytest.raises(GuideUnavailable):
        index.search("undo")
    assert index.build() == 6

    reopened = GuideIndex(path, tmp_path)
    reopened._embedding = FixtureEmbeddings()
    results = reopened.search("undo")
    assert [source["id"] for source in results] == ["correcting-a-contribution"]
    assert "before a payout" in results[0]["excerpt"]
    assert reopened.search("unrelated") == []


@pytest.mark.parametrize(("paid", "payout", "status", "outstanding"), [
    (0, None, "collecting", "200.50"),
    (2, None, "ready", "0.00"),
    (2, 200.50, "paid", "0.00"),
])
def test_review_calculates_money_and_status(paid, payout, status, outstanding):
    review = review_round({"currency": "PKR", "rounds": [{
        "round_no": 1, "participants": 2, "paid": paid, "payout_amount": payout,
        "contribution_amount": 100.25, "due_date": "2026-12-20",
    }]}, None)
    assert review["status"] == status
    assert review["outstanding"] == outstanding
    assert review["expected"] == "200.50"


def test_empty_ledger_yields_no_amounts():
    assert review_round({"rounds": []}, None) == {"status": "no_rounds", "round_no": None}
