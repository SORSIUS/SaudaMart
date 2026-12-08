import json

import httpx
import pytest
from fastapi.testclient import TestClient

from saudamart.create_app import create_app
from saudamart.Settings import Settings


ID = "aaaaaaaa-0000-4000-8000-000000000001"
TODAY = "2026-12-03T12:00:00Z"
HEADERS = {"Authorization": "Bearer caller-jwt"}
SETTINGS = Settings(supabase_url="https://supabase.example", supabase_key="publishable")
PREFIX = "/v1/marketplace"
BUSINESS = f"/businesses/{ID}"


@pytest.mark.parametrize(("method", "path", "body", "command", "arguments", "rpc_response", "status"), [
    ("GET", "/me", None, "me", {}, {"user_id": ID, "display_name": "Owner", "businesses": []}, 200),
    ("GET", BUSINESS + f"/locations/{ID}/catalog", None, "catalog_drafts",
     {"p_business": ID, "p_location": ID}, [], 200),
    ("POST", BUSINESS + f"/locations/{ID}/catalog", {"canonical_code": "TEA100", "merchant_code": "LOCAL"},
     "create_catalog_draft", {"p_business": ID, "p_location": ID, "p_canonical_code": "TEA100",
                              "p_merchant_code": "LOCAL"}, ID, 201),
    ("GET", BUSINESS + "/team", None, "team", {"p_business": ID}, {"members": [], "invites": []}, 200),
    ("POST", "/businesses", {"creation_key": ID, "legal_name": " Tea Shop ", "public_name": "Tea"},
     "create_business", {"p_creation_key": ID, "p_legal_name": "Tea Shop", "p_public_name": "Tea"}, ID, 201),
    ("POST", BUSINESS + "/locations", {"label": "North", "dispatch_area": "Pickup"},
     "create_location", {"p_business": ID, "p_label": "North", "p_dispatch_area": "Pickup"}, ID, 201),
    ("POST", BUSINESS + "/invites", {"email": "staff@example.test", "role": "stock_clerk"},
     "invite_staff", {"p_business": ID, "p_email": "staff@example.test", "p_role": "stock_clerk"},
     {"id": ID, "code": ID, "expires_at": TODAY}, 201),
    ("POST", "/invites/accept", {"code": ID}, "accept_invite", {"p_code": ID}, ID, 200),
    ("DELETE", BUSINESS + f"/invites/{ID}", None, "revoke_invite", {"p_business": ID, "p_invite": ID}, None, 204),
    ("PUT", BUSINESS + f"/members/{ID}/locations/{ID}", None, "grant_location",
     {"p_business": ID, "p_member": ID, "p_location": ID}, None, 204),
    ("DELETE", BUSINESS + f"/members/{ID}", None, "revoke_member", {"p_business": ID, "p_member": ID}, None, 204),
    ("POST", BUSINESS + "/verifications", {"capability": "sell"}, "submit_verification",
     {"p_business": ID, "p_capability": "sell"}, ID, 201),
    ("GET", "/review/verifications", None, "assigned_verifications", {}, [], 200),
    ("PUT", f"/review/verifications/{ID}", {"decision": "approved", "reason": "Evidence reviewed"},
     "decide_verification", {"p_case": ID, "p_decision": "approved", "p_reason": "Evidence reviewed"}, None, 204),
])
def test_marketplace_routes_forward_only_validated_inputs(method, path, body, command, arguments, rpc_response, status):
    def supabase(request):
        assert request.url == f"https://supabase.example/rest/v1/rpc/marketplace_{command}"
        assert request.headers["authorization"] == "Bearer caller-jwt"
        assert request.headers["apikey"] == "publishable"
        assert json.loads(request.content) == arguments
        return httpx.Response(200, json=rpc_response)

    app = create_app(SETTINGS, transport=httpx.MockTransport(supabase))
    with TestClient(app) as client:
        response = client.request(method, PREFIX + path, json=body, headers=HEADERS)

    assert response.status_code == status, response.text
    if method == "GET":
        assert response.headers["cache-control"] == "no-store"
    if status == 204:
        assert response.content == b""
    elif command == "invite_staff":
        assert response.headers["cache-control"] == "no-store"
        assert response.json()["code"] == ID


@pytest.mark.parametrize(("upstream", "code", "status"), [
    (401, "PGRST301", 401), (403, "42501", 403), (409, "23505", 409),
    (400, "22023", 422), (404, "PGRST202", 503), (429, "rate_limit", 429),
    (500, "40P01", 503), (500, "unexpected", 502),
])
def test_marketplace_errors_do_not_leak_database_details(upstream, code, status):
    transport = httpx.MockTransport(lambda _: httpx.Response(
        upstream, json={"code": code, "message": "internal database diagnostic"}
    ))
    with TestClient(create_app(SETTINGS, transport=transport)) as client:
        response = client.get(PREFIX + "/me", headers=HEADERS)
    assert response.status_code == status
    assert "internal database diagnostic" not in response.text


def test_marketplace_auth_validation_and_cors():
    def unexpected(_):
        pytest.fail("Invalid or unconfigured request reached Supabase")

    with TestClient(create_app(SETTINGS, transport=httpx.MockTransport(unexpected))) as client:
        assert client.get(PREFIX + "/me").status_code == 401
        assert client.post(PREFIX + BUSINESS + "/invites", headers=HEADERS,
                           json={"email": "owner@example.test", "role": "owner"}).status_code == 422
        preflight = client.options(PREFIX + "/me", headers={
            "Origin": "http://localhost:5173", "Access-Control-Request-Method": "GET",
            "Access-Control-Request-Headers": "authorization",
        })
        assert preflight.status_code == 200
        assert preflight.headers["access-control-allow-origin"] == "http://localhost:5173"

    settings = Settings(supabase_url="", supabase_key="")
    with TestClient(create_app(settings, transport=httpx.MockTransport(unexpected))) as client:
        assert client.get(PREFIX + "/me", headers=HEADERS).status_code == 503


def test_bulk_estimate_uses_the_saved_offer_and_includes_delivery():
    def supabase(request):
        assert request.url.path.endswith("/marketplace_offer_terms")
        return httpx.Response(200, json={"version_no": 1, "packs_per_carton": 10, "carton_price_minor": 260000,
                                        "minimum_paid_cartons": 1, "buy_cartons": 10, "free_cartons": 1})

    path = PREFIX + BUSINESS + f"/locations/{ID}/catalog/{ID}/bulk-terms/estimate"
    with TestClient(create_app(SETTINGS, transport=httpx.MockTransport(supabase))) as client:
        data = {"requested_packs": 100, "available_cartons": 11, "delivery_minor": 10000, "budget_minor": 3000000}
        response = client.post(path, json=data, headers=HEADERS)
        assert response.status_code == 200
        assert response.json()["total_minor"] == 2610000
        assert response.json()["order"]["packs_received"] == 110
        response = client.post(path, json={**data, "available_cartons": 10}, headers=HEADERS)
        assert response.json() == {"order": None, "total_minor": None, "offer_version": 1,
                                   "available_cartons": 10, "stock_source": "manual"}


def test_branch_estimate_uses_whole_cartons_and_rejects_stale_terms():
    terms = {"version_no": 2, "packs_per_carton": 10, "carton_price_minor": 260000,
             "minimum_paid_cartons": 1, "buy_cartons": 10, "free_cartons": 1}

    def supabase(request):
        assert request.url.path.endswith("/marketplace_stock_estimate_context")
        return httpx.Response(200, json={"terms": terms, "available_packs": 119})

    path = PREFIX + BUSINESS + f"/locations/{ID}/catalog/{ID}/bulk-terms/estimate"
    data = {"requested_packs": 100, "delivery_minor": 10000, "budget_minor": 3000000}
    with TestClient(create_app(SETTINGS, transport=httpx.MockTransport(supabase))) as client:
        assert client.post(path, json={**data, "expected_version": 1}, headers=HEADERS).status_code == 409
        result = client.post(path, json={**data, "expected_version": 2}, headers=HEADERS).json()
        assert result["available_cartons"] == 11
        assert result["stock_source"] == "branch"
        assert result["offer_version"] == 2
        assert result["total_minor"] == 2610000


def test_branch_adjustment_validates_input_and_keeps_pooled_requests_separate():
    identities = iter(["Bearer caller-jwt", "Bearer separate-user"])

    def supabase(request):
        assert request.headers["authorization"] == next(identities)
        assert "cookie" not in request.headers
        assert request.url.path.endswith("/marketplace_adjust_branch_stock")
        assert json.loads(request.content)["p_delta_packs"] == -2
        return httpx.Response(200, json={"available_packs": 5, "movements": []},
                              headers={"Set-Cookie": "disposable=fixture; Path=/"})

    path = PREFIX + BUSINESS + f"/locations/{ID}/stock/{ID}"
    data = {"operation_id": ID, "delta_packs": -2, "reason": "Damaged"}
    with TestClient(create_app(SETTINGS, transport=httpx.MockTransport(supabase))) as client:
        for invalid in (0, "-2", True):
            assert client.post(path, json={**data, "delta_packs": invalid}, headers=HEADERS).status_code == 422
        assert client.post(path, json=data, headers=HEADERS).json()["available_packs"] == 5
        assert client.post(path, json=data, headers={"Authorization": "Bearer separate-user"}).status_code == 200


def test_marketplace_handles_network_failure():
    def unavailable(request):
        raise httpx.ConnectError("private network failure", request=request)

    with TestClient(create_app(SETTINGS, transport=httpx.MockTransport(unavailable))) as client:
        assert client.get(PREFIX + "/me", headers=HEADERS).status_code == 502


def test_marketplace_handles_invalid_success_response():
    transport = httpx.MockTransport(lambda _: httpx.Response(
        200, json={"unexpected": "internal database diagnostic"}
    ))
    with TestClient(create_app(SETTINGS, transport=transport)) as client:
        response = client.get(PREFIX + "/me", headers=HEADERS)

    assert response.status_code == 502
    assert response.json() == {"detail": "Marketplace data is temporarily unavailable."}
