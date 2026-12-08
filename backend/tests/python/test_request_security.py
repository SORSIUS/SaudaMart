import httpx
import pytest
from fastapi.testclient import TestClient

from saudamart.Settings import Settings
from saudamart.create_app import create_app
from saudamart.request_security import MAX_MARKETPLACE_BODY

MARKETPLACE = "/v1/marketplace/businesses"


@pytest.mark.parametrize("streaming", [False, True])
def test_marketplace_rejects_oversized_requests(streaming):
    with TestClient(create_app()) as client:
        data = b" " * MAX_MARKETPLACE_BODY
        content = iter((data, b" ")) if streaming else data + b" "
        response = client.post(MARKETPLACE, content=content, headers={
            "Content-Type": "application/json", "Origin": "http://localhost:5173",
        })
    assert response.status_code == 413
    assert response.json() == {"detail": "Marketplace request is too large."}
    assert response.headers["access-control-allow-origin"] == "http://localhost:5173"
    assert response.headers["cache-control"] == "no-store"


def test_validation_does_not_echo_request_values():
    def unexpected(_request):
        pytest.fail("Invalid input must not reach Supabase.")

    settings = Settings(supabase_url="https://database.example.test", supabase_key="local-fixture")
    with TestClient(create_app(settings, transport=httpx.MockTransport(unexpected))) as client:
        response = client.post(MARKETPLACE, json={"marker": "example-private-form-value"},
                               headers={"Authorization": "Bearer local-fixture"})
    assert response.status_code == 422
    assert response.json() == {"detail": "Request fields are invalid."}


@pytest.mark.parametrize(("path", "method"), [("/v1/marketplace/me", "GET"), ("/v1/auth/email-hook", "POST")])
def test_private_errors_have_security_headers(path, method):
    with TestClient(create_app()) as client:
        response = client.request(method, path)
    assert response.status_code in {401, 503}
    assert response.headers["cache-control"] == "no-store"
    assert response.headers["x-content-type-options"] == "nosniff"
    assert response.headers["x-frame-options"] == "DENY"
    assert response.headers["referrer-policy"] == "no-referrer"


def test_cors_omits_access_for_an_unconfigured_origin():
    with TestClient(create_app()) as client:
        response = client.options(MARKETPLACE, headers={
            "Origin": "https://unconfigured.example.test",
            "Access-Control-Request-Method": "POST",
            "Access-Control-Request-Headers": "authorization,content-type",
        })
    assert response.status_code == 400
    assert "access-control-allow-origin" not in response.headers
