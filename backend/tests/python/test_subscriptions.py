import json
from uuid import uuid4

import httpx
import pytest
from fastapi.testclient import TestClient

from saudamart.Settings import Settings
from saudamart.create_app import create_app

BUSINESS = str(uuid4())
PATH = f"/v1/marketplace/businesses/{BUSINESS}/research"
HEADERS = {"Authorization": "Bearer workspace-owner"}
SUBSCRIPTION = {
    "status": "active", "source": "promotion", "remaining_days": 30, "renewal": "none",
    "starts_at": "2026-12-09T00:00:00Z", "as_of": "2026-12-09T00:00:00Z",
    "ends_at": "2027-01-08T00:00:00Z", "history": [],
}


@pytest.mark.parametrize(("outcome", "status"), [
    ("activated", 200), ("invalid", 422), ("already_redeemed", 409),
    ("already_pro", 409), ("rate_limited", 429), ("unrecognized", 502),
])
def test_promotion_outcomes(outcome, status):
    def rpc(request):
        assert request.url.path.endswith("/marketplace_research_redeem")
        assert request.headers["authorization"] == HEADERS["Authorization"]
        assert json.loads(request.content) == {"p_business": BUSINESS, "p_code": "Suleiman"}
        return httpx.Response(200, json={"outcome": outcome, "subscription": SUBSCRIPTION})

    settings = Settings(supabase_url="http://localhost:54321", supabase_key="test-public")
    with TestClient(create_app(settings, transport=httpx.MockTransport(rpc))) as client:
        result = client.post(PATH + "/subscription/redeem", json={"code": " Suleiman "}, headers=HEADERS)
        assert result.status_code == status
        if status == 200:
            assert result.json() == SUBSCRIPTION


def test_promotion_rejects_incomplete_subscription_response():
    def rpc(_request):
        return httpx.Response(200, json={"outcome": "activated", "subscription": {"status": "active"}})

    settings = Settings(supabase_url="http://localhost:54321", supabase_key="test-public")
    with TestClient(create_app(settings, transport=httpx.MockTransport(rpc))) as client:
        result = client.post(PATH + "/subscription/redeem", json={"code": "Suleiman"}, headers=HEADERS)
    assert result.status_code == 502
    assert result.json() == {"detail": "Marketplace data is temporarily unavailable."}


def test_cancel_and_pro_gate_use_authenticated_rpcs():
    commands = []

    def rpc(request):
        assert request.headers["authorization"] == HEADERS["Authorization"]
        args = json.loads(request.content)
        assert args["p_business"] == BUSINESS
        if request.url.path.endswith("/marketplace_research_cancel_renewal"):
            commands.append("cancel")
            return httpx.Response(200, json={**SUBSCRIPTION, "renewal": "cancelled"})
        assert request.url.path.endswith("/marketplace_research_reserve_for_goal")
        assert args["p_objective"] == "lowest_unit_cost"
        commands.append("check")
        return httpx.Response(403)

    def unexpected(_):
        pytest.fail("A denied Pro request must not reach Groq.")

    settings = Settings(supabase_url="http://localhost:54321", supabase_key="test-public",
                        groq_api_key="not-used", research_signing_key="test-key" * 5)
    app = create_app(settings, transport=httpx.MockTransport(rpc), research_transport=httpx.MockTransport(unexpected))
    with TestClient(app) as client:
        cancel = client.put(PATH + "/subscription/cancel-renewal", headers=HEADERS)
        assert cancel.status_code == 200 and cancel.json()["status"] == "active"
        assert client.post(PATH + "/runs", headers=HEADERS, json={
            "query": "tea", "requested_packs": 100, "budget_minor": 3000000, "objective": "lowest_unit_cost",
        }).status_code == 403
    assert commands == ["cancel", "check"]
