"""Use native Supabase and BGE with a deterministic model tool response."""

import base64
import json
import sys
from time import perf_counter
from urllib.parse import urlparse

import httpx
from fastapi.testclient import TestClient

from saudamart.Settings import Settings
from saudamart.create_app import create_app
from saudamart.research.sheets import COLUMNS


def run(config):
    assert urlparse(config["supabase"]).hostname in {"localhost", "127.0.0.1", "::1"}
    calls = []

    def model(request):
        assert request.url.host == "api.groq.com"
        assert request.headers["authorization"] == "Bearer disposable-model-fixture"
        body = request.content.decode()
        assert all(value not in body for value in ("TEA100", "Supplier A", "black tea", *config["tokens"].values()))
        name = json.loads(body)["tools"][0]["function"]["name"]
        calls.append(name)
        return httpx.Response(200, json={"choices": [{"message": {"tool_calls": [
            {"id": str(len(calls)), "type": "function", "function": {"name": name, "arguments": "{}"}},
        ]}}], "usage": {"prompt_tokens": 12, "completion_tokens": 4}})

    settings = Settings(supabase_url=config["supabase"], supabase_key=config["key"],
                        groq_api_key="disposable-model-fixture", research_signing_key="test-only" * 4)
    app = create_app(settings, research_transport=httpx.MockTransport(model))
    path = f"/v1/marketplace/businesses/{config['business']}/research"
    with TestClient(app) as client:
        def request(method, suffix, *, data=None, status=200, role="owner"):
            headers = {"Authorization": "Bearer " + config["tokens"][role]}
            response = client.request(method, path + suffix, json=data, headers=headers)
            assert response.status_code == status, f"{method} {suffix} returned {response.status_code}, expected {status}"
            return response.json() if response.content else None

        def upload(name, row):
            payload = base64.b64encode((",".join(COLUMNS) + "\n" + row + "\n").encode()).decode()
            return request("POST", "/sheets", data={"name": name, "payload": payload}, status=201)["id"]

        started = perf_counter()
        upload("BGE rice.csv", "RICE1,Basmati rice 5 kg,Mill R,6,5000,1,0,0,20,0")
        first_import = perf_counter() - started
        first = upload("BGE tea A.csv", "TEA100,Loose leaf black tea 100 g,Supplier A,12,2880,1,0,0,20,0")
        second = upload("BGE tea B.csv", "TEA100,Loose leaf black tea 100 g,Supplier B,10,2600,1,10,1,20,0")
        goal = {"query": "loose leaf black tea 100 g", "requested_packs": 100, "budget_minor": 3_000_000}
        request("POST", "/runs", data=goal, status=403, role="outsider")
        request("POST", "/runs", data=goal, status=403, role="staff")
        assert not calls

        started = perf_counter()
        found = request("POST", "/runs", data=goal, status=201)["result"]
        semantic_time = perf_counter() - started
        assert found["outcome"] == "request_clarification"
        assert [candidate["code"] for candidate in found["candidates"]] == ["TEA100"], found["candidates"]
        assert found["offers"] == []

        goal["product_code"] = "TEA100"
        draft = request("POST", "/runs", data=goal, status=201)
        result = draft["result"]
        assert result["trace"] == ["retrieve_offers", "compare_offers", "prepare_draft"]
        assert result["usage"]["input_tokens"] == 36
        assert [(offer["sheet_id"], offer["source"], offer["order"]["total_minor"]) for offer in result["offers"]] == [
            (first, "Row 2", 2_592_000), (second, "Row 2", 2_600_000),
        ]
        approval = f"/runs/{draft['id']}/approval"
        request("PUT", approval, status=403, role="outsider")
        request("PUT", approval, status=204)
        assert any(item["id"] == draft["id"] and item["status"] == "approved" for item in request("GET", "")["drafts"])

        goal["objective"] = "lowest_unit_cost"
        unit_draft = request("POST", "/runs", data=goal, status=201)
        assert unit_draft["result"]["offers"][0]["sheet_id"] == second
        assert upload("BGE tea B.csv", "TEA100,Loose leaf black tea 100 g,Supplier B,10,2900,1,10,1,20,0") == second
        request("PUT", f"/runs/{unit_draft['id']}/approval", status=409)

        request("DELETE", f"/sheets/{first}", status=204)
        request("DELETE", f"/sheets/{second}", status=204)
        del goal["product_code"]
        no_context = request("POST", "/runs", data=goal, status=201)["result"]
        assert no_context["outcome"] == "request_clarification" and no_context["candidates"] == []
        workspace = request("GET", "")
        assert workspace["runs_used"] == 5
        assert workspace["plan"] == "pro" and workspace["subscription"]["renewal"] == "cancelled"
        print(f"Native supplier workflow passed. First import {first_import:.2f}s, warm semantic run {semantic_time:.2f}s.")


if __name__ == "__main__":
    run(json.load(sys.stdin))
