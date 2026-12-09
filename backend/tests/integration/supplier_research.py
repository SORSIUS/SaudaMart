"""Use native Supabase and BGE with a deterministic model tool response."""

import base64
import json
import sys
from concurrent.futures import ThreadPoolExecutor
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
        def request(method, suffix, *, data=None, status=200, role="owner", workspace=path):
            headers = {"Authorization": "Bearer " + config["tokens"][role]}
            response = client.request(method, workspace + suffix, json=data, headers=headers)
            assert response.status_code == status, f"{method} {suffix} returned {response.status_code}, expected {status}"
            assert response.headers["cache-control"] == "no-store"
            return response.json() if response.content else None

        def upload(name, row, **scope):
            payload = base64.b64encode((",".join(COLUMNS) + "\n" + row + "\n").encode()).decode()
            return request("POST", "/sheets", data={"name": name, "payload": payload}, status=201, **scope)["id"]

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

        other = f"/v1/marketplace/businesses/{config['other_business']}/research"
        scopes = [{"workspace": path, "role": "owner"}, {"workspace": other, "role": "outsider"}]
        markers = ["USER_A_PRIVATE_DOCUMENT_8472", "USER_B_PRIVATE_DOCUMENT_9361"]
        codes = ["PRIVATEA8472", "PRIVATEB9361"]
        filename = "independent-evidence.csv"
        rows = [f"{code},{marker},{marker},12,2000,1,0,0,20,0" for code, marker in zip(codes, markers)]
        goal = {"requested_packs": 12, "budget_minor": 300_000}
        with ThreadPoolExecutor(max_workers=2) as pool:
            sheets = list(pool.map(lambda i: upload(filename, rows[i], **scopes[i]), range(2)))
            drafts = list(pool.map(lambda i: request("POST", "/runs", data={
                **goal, "query": markers[i], "product_code": codes[i],
            }, status=201, **scopes[i]), range(2)))
        assert sheets[0] != sheets[1]

        for i, scope in enumerate(scopes):
            j = 1 - i
            foreign = {"workspace": scopes[j]["workspace"], "role": scope["role"]}
            visible = request("GET", "", **scope)
            assert markers[j] not in json.dumps(visible)
            assert sheets[j] not in json.dumps(visible)
            assert drafts[j]["id"] not in json.dumps(visible)
            offer, = drafts[i]["result"]["offers"]
            assert (offer["supplier"], offer["sheet_id"], offer["source"]) == (markers[i], sheets[i], "Row 2")
            assert request("GET", "", status=403, **foreign)
            request("DELETE", f"/sheets/{sheets[j]}", status=403, **foreign)
            request("DELETE", f"/sheets/{sheets[j]}", status=404, **scope)
            request("PUT", f"/runs/{drafts[j]['id']}/approval", status=409, **scope)
            no_match = request("POST", "/runs", data={
                **goal, "query": markers[j], "product_code": codes[j],
            }, status=201, **scope)["result"]
            assert no_match["offers"] == [] and no_match["candidates"] == []
            semantic = request("POST", "/runs", data={**goal, "query": markers[j]}, status=201, **scope)["result"]
            assert markers[j] not in json.dumps(semantic["candidates"])
            assert codes[j] not in [candidate["code"] for candidate in semantic["candidates"]]

        assert upload(filename, rows[0], **scopes[0]) == sheets[0]
        request("DELETE", f"/sheets/{sheets[0]}", status=204, **scopes[0])
        second_sheet, = request("GET", "", **scopes[1])["sheets"]
        assert (second_sheet["id"], second_sheet["revision"]) == (sheets[1], 1)
        for n in range(3):
            upload(f"quota-{n}.csv", rows[1], **scopes[1])

        def try_last_slot(n):
            payload = base64.b64encode((",".join(COLUMNS) + "\n" + rows[1]).encode()).decode()
            return client.post(other + "/sheets", json={"name": f"last-slot-{n}.csv", "payload": payload},
                               headers={"Authorization": "Bearer " + config["tokens"]["outsider"]}).status_code

        with ThreadPoolExecutor(max_workers=2) as pool:
            assert sorted(pool.map(try_last_slot, range(2))) == [201, 409]
        assert len(request("GET", "", **scopes[1])["sheets"]) == 5
        print("Independent tenant profiles and inventory passed. Concurrent private sheets, drafts and citations stayed isolated.")


if __name__ == "__main__":
    run(json.load(sys.stdin))
