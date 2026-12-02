import json

import httpx
import pytest
from fastapi.testclient import TestClient

from rotating_savings_ledger.Settings import Settings
from rotating_savings_ledger.create_app import create_app

SCHEME = "11111111-1111-1111-1111-111111111111"
SETTINGS = Settings(supabase_url="https://database.test", supabase_key="public", groq_key="secret")
REQUEST = {"scheme_id": SCHEME, "question": "What is due?"}
HEADERS = {"Authorization": "Bearer user-session"}
SUMMARY = {
    "currency": "PKR",
    "rounds": [
        {"round_no": 2, "paid": 1, "participants": 2, "contribution_amount": 1500.25,
         "due_date": "2026-12-20", "payout_amount": None},
        {"round_no": 1, "paid": 2, "participants": 2, "contribution_amount": 1500.25,
         "due_date": "2026-12-13", "payout_amount": 3000.50},
    ],
}
GUIDE = [{"id": "collecting-contributions", "title": "Collecting contributions",
          "excerpt": "A payout requires every eligible contribution."}]


def provider_message(message):
    return httpx.Response(200, json={"choices": [{"message": message}]})


def tool_call(name, arguments):
    return provider_message({"tool_calls": [{
        "id": name, "type": "function", "function": {"name": name, "arguments": json.dumps(arguments)}
    }]})


def make_client(respond, search=lambda _: GUIDE):
    return TestClient(create_app(SETTINGS, httpx.MockTransport(respond), search))


@pytest.mark.parametrize("round_arguments", [{"round_no": 1}, {"round_no": None}, {}])
def test_agent_reads_calculates_retrieves_and_cites_selected_scheme(round_arguments):
    calls = []
    queries = []

    def respond(request):
        calls.append(str(request.url))
        payload = json.loads(request.content)
        if request.url.host == "database.test":
            assert request.headers["Authorization"] == "Bearer user-session"
            assert payload == {"p_scheme": SCHEME}
            return httpx.Response(200, json=SUMMARY)
        assert request.headers["Authorization"] == "Bearer secret"
        assert payload["model"] == "openai/gpt-oss-120b"
        if "tools" in payload:
            assert payload["tool_choice"] == "required"
            name = payload["tools"][0]["function"]["name"]
            if name == "read_ledger_summary":
                return tool_call(name, {})
            assert name == "review_round"
            assert payload["tools"][0]["function"]["parameters"]["properties"]["round_no"]["type"] == ["integer", "null"]
            assert json.loads(payload["messages"][-1]["content"]) == SUMMARY
            return tool_call(name, round_arguments)
        evidence = json.loads(payload["messages"][-1]["content"])
        assert evidence["review"]["outstanding"] == "1500.25"
        assert evidence["guide_passages"] == GUIDE
        assert "user-session" not in str(payload)
        return provider_message({"content": "One contribution remains. See Collecting contributions."})

    def search(query):
        queries.append(query)
        return GUIDE

    client = make_client(respond, search)
    assert client.get("/health").json() == {"status": "ok"}
    assert client.post("/v1/assistant", json=REQUEST).status_code in (401, 403)
    result = client.post("/v1/assistant", json={**REQUEST, "review_latest": True}, headers=HEADERS)
    assert result.status_code == 200
    body = result.json()
    assert body["review"]["round_no"] == 2
    assert body["review"]["status"] == "collecting"
    assert body["review"]["expected"] == "3000.50"
    assert body["sources"] == GUIDE
    assert len(calls) == 4
    assert queries == ["collecting outstanding contributions before recording a payout"]


def test_agent_never_calls_groq_for_inaccessible_scheme():
    def respond(request):
        assert request.url.host == "database.test"
        return httpx.Response(200, json=None)

    client = make_client(respond, lambda _: pytest.fail("Inaccessible scheme triggered search"))
    assert client.post("/v1/assistant", json=REQUEST, headers=HEADERS).status_code == 404


def test_agent_handles_invalid_provider_messages_without_exposing_payload():
    def respond(request):
        if request.url.host == "database.test":
            return httpx.Response(200, json={"currency": "PKR", "rounds": []})
        return httpx.Response(200, json={"choices": [{"message": ["invalid provider content"]}]})

    client = make_client(respond)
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

    client = make_client(respond)
    result = client.post("/v1/assistant", json=REQUEST, headers=HEADERS)
    assert result.status_code == 429
    assert result.json() == {"detail": "The assistant is busy. Try again shortly."}
    assert len(calls) == 1


@pytest.mark.parametrize("arguments", [{"scheme_id": SCHEME}, {"round_no": True}, {"round_no": 0}])
def test_invalid_review_arguments_do_not_reach_retrieval(arguments):
    def respond(request):
        if request.url.host == "database.test":
            return httpx.Response(200, json=SUMMARY)
        name = json.loads(request.content)["tools"][0]["function"]["name"]
        return tool_call(name, {} if name == "read_ledger_summary" else arguments)

    result = make_client(respond, lambda _: pytest.fail("Invalid tool call reached search"))
    assert result.post("/v1/assistant", json=REQUEST, headers=HEADERS).status_code == 502


def test_missing_index_reports_unavailable_before_calling_groq(tmp_path):
    from dataclasses import replace

    def respond(request):
        assert request.url.host == "database.test"
        return httpx.Response(200, json=SUMMARY)

    settings = replace(SETTINGS, guide_index=tmp_path / "missing.sqlite")
    client = TestClient(create_app(settings, httpx.MockTransport(respond)))
    assert client.post("/v1/assistant", json=REQUEST, headers=HEADERS).status_code == 503


def test_explicit_round_outside_ledger_window_returns_no_amounts():
    def respond(request):
        if request.url.host == "database.test":
            return httpx.Response(200, json=SUMMARY)
        payload = json.loads(request.content)
        if not payload.get("tools"):
            return provider_message({"content": "Round 99 is outside the review window."})
        name = payload["tools"][0]["function"]["name"]
        return tool_call(name, {} if name == "read_ledger_summary" else {"round_no": 99})

    client = make_client(respond, lambda _: [])
    response = client.post("/v1/assistant", json={**REQUEST, "question": "Review round 99"}, headers=HEADERS)
    assert response.status_code == 200
    assert response.json()["review"] == {"status": "outside_window", "round_no": 99}
    assert response.json()["sources"] == []
