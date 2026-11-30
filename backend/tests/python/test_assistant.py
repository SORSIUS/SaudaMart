import json

import httpx
from fastapi.testclient import TestClient

from rotating_savings_ledger.Settings import Settings
from rotating_savings_ledger.create_app import create_app

SCHEME = "11111111-1111-1111-1111-111111111111"
SETTINGS = Settings(supabase_url="https://database.test", supabase_key="public", groq_key="secret")
REQUEST = {"scheme_id": SCHEME, "question": "What is due?"}
HEADERS = {"Authorization": "Bearer user-session"}


def test_agent_reads_only_selected_summary_and_uses_two_provider_calls():
    summary = {"currency": "PKR", "rounds": [{"round_no": 1, "paid": 0}]}
    calls = []

    def respond(request):
        calls.append(str(request.url))
        payload = json.loads(request.content)
        if request.url.host == "database.test":
            assert request.headers["Authorization"] == "Bearer user-session"
            assert payload == {"p_scheme": SCHEME}
            return httpx.Response(200, json=summary)
        assert request.headers["Authorization"] == "Bearer secret"
        assert payload["model"] == "openai/gpt-oss-120b"
        if "tools" in payload:
            assert payload["tool_choice"] == "required"
            message = {"tool_calls": [{
                "id": "summary", "type": "function",
                "function": {"name": "read_ledger_summary", "arguments": "{}"},
            }]}
        else:
            assert json.loads(payload["messages"][-1]["content"]) == summary
            message = {"content": "Round 1 has no recorded payments."}
        return httpx.Response(200, json={"choices": [{"message": message}]})

    client = TestClient(create_app(SETTINGS, httpx.MockTransport(respond)))
    assert client.get("/health").json() == {"status": "ok"}
    assert client.post("/v1/assistant", json=REQUEST).status_code in (401, 403)
    result = client.post("/v1/assistant", json=REQUEST, headers=HEADERS)
    assert result.json() == {"answer": "Round 1 has no recorded payments."}
    assert len(calls) == 3


def test_agent_never_calls_groq_for_inaccessible_scheme():
    def respond(request):
        assert request.url.host == "database.test"
        return httpx.Response(200, json=None)

    client = TestClient(create_app(SETTINGS, httpx.MockTransport(respond)))
    assert client.post("/v1/assistant", json=REQUEST, headers=HEADERS).status_code == 404


def test_agent_handles_invalid_provider_messages_without_exposing_payload():
    def respond(request):
        if request.url.host == "database.test":
            return httpx.Response(200, json={"currency": "PKR", "rounds": []})
        return httpx.Response(200, json={"choices": [{"message": ["invalid provider content"]}]})

    client = TestClient(create_app(SETTINGS, httpx.MockTransport(respond)))
    result = client.post("/v1/assistant", json=REQUEST, headers=HEADERS)
    assert result.status_code == 502
    assert result.json() == {"detail": "The ledger assistant is temporarily unavailable."}


def test_agent_reports_provider_rate_limit_without_retrying():
    calls = []

    def respond(request):
        if request.url.host == "database.test":
            return httpx.Response(200, json={"currency": "PKR", "rounds": []})
        calls.append(request)
        return httpx.Response(429, json={"error": "provider details"})

    client = TestClient(create_app(SETTINGS, httpx.MockTransport(respond)))
    result = client.post("/v1/assistant", json=REQUEST, headers=HEADERS)
    assert result.status_code == 429
    assert result.json() == {"detail": "The assistant is busy. Try again shortly."}
    assert len(calls) == 1
