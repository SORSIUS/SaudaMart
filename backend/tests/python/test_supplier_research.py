import asyncio
import base64
import io
import json
from uuid import uuid4

import httpx
import pytest
from fastapi.testclient import TestClient
from pypdf import PdfWriter
from pypdf.generic import DecodedStreamObject, DictionaryObject, NameObject

from saudamart.Settings import Settings
from saudamart.create_app import create_app
from saudamart.research.sheets import COLUMNS, MAX_FILE, parse_sheet

BUSINESS = str(uuid4())
RUN = str(uuid4())
PATH = f"/v1/marketplace/businesses/{BUSINESS}/research"
HEADER = ",".join(COLUMNS)
FIRST = "TEA100,Black tea 100 g,Supplier A,12,2880,1,0,0,20,0"
SECOND = "TEA100,Black tea 100 g,Supplier B,10,2600,1,10,1,20,0"


def encoded(row):
    return base64.b64encode(f"{HEADER}\n{row}\n".encode()).decode()


def test_plan_api_validates_duration_and_respects_database_permissions():
    requests = []

    def database(request):
        requests.append(request.url.path)
        assert json.loads(request.content) == {"p_business": BUSINESS, "p_pro_days": 30}
        return httpx.Response(403)

    settings = Settings(supabase_url="https://db.example.test", supabase_key="publishable")
    with TestClient(create_app(settings, transport=httpx.MockTransport(database))) as client:
        url = f"/v1/marketplace/research-admin/{BUSINESS}"
        headers = {"Authorization": "Bearer test-caller"}
        assert client.put(url, json={"pro_days": 366}, headers=headers).status_code == 422
        assert client.put(url, json={"pro_days": 30}, headers=headers).status_code == 403
    assert requests == ["/rest/v1/rpc/marketplace_research_set_plan"]


def test_parser_normalizes_paisa_and_refuses_duplicate_codes():
    row = parse_sheet("first.csv", encoded(FIRST))[0]
    assert (row.source, row.carton_price_minor, row.product_code) == ("Row 2", 288000, "TEA100")
    with pytest.raises(ValueError, match="one row"):
        parse_sheet("first.csv", encoded(FIRST + "\n" + SECOND))


def test_text_pdf_cites_the_page():
    writer = PdfWriter()
    page = writer.add_blank_page(width=1800, height=300)
    font = DictionaryObject({NameObject("/Type"): NameObject("/Font"),
                             NameObject("/Subtype"): NameObject("/Type1"),
                             NameObject("/BaseFont"): NameObject("/Helvetica")})
    page[NameObject("/Resources")] = DictionaryObject({
        NameObject("/Font"): DictionaryObject({NameObject("/F1"): font}),
    })
    content = DecodedStreamObject()
    content.set_data(("BT /F1 12 Tf 30 220 Td (OFFER|" + FIRST.replace(",", "|") + ") Tj ET").encode())
    page[NameObject("/Contents")] = writer._add_object(content)
    output = io.BytesIO()
    writer.write(output)
    row = parse_sheet("supplier.pdf", base64.b64encode(output.getvalue()).decode())[0]
    assert row.source == "Page 1"
    assert row.carton_price_minor == 288000


@pytest.mark.parametrize("mode", ["draft", "unit_cost", "no_fit", "clarify", "unexpected_tool", "busy"])
def test_research_runs_real_tool_loop_against_provider_contract(monkeypatch, mode):
    async def vector(texts, *, query=False):
        assert texts
        return ["[1,0]"] * len(texts)

    monkeypatch.setattr("saudamart.routes.research.embed", vector)
    monkeypatch.setattr("saudamart.research.agent.embed", vector)
    sheets = []
    runs = []
    calls = []

    def database(request):
        call = request.url.path.rsplit("/", 1)[-1]
        args = json.loads(request.content)
        assert request.headers["authorization"] == "Bearer test-caller"
        assert args["p_business"] == BUSINESS
        if call.endswith("reserve_for_goal"):
            assert args["p_objective"] == ("lowest_unit_cost" if mode == "unit_cost" else "lowest_total")
            return httpx.Response(200, json=RUN)
        if call.endswith("reserve"):
            return httpx.Response(200, json=RUN)
        if call.endswith("import"):
            for item in args["p_offers"]:
                sheets.append(dict(item, sheet=args["p_name"], sheet_id=str(uuid4()), revision=1))
            return httpx.Response(200, json=sheets[-1]["sheet_id"])
        if call.endswith("find"):
            assert args["p_run"] == RUN
            return httpx.Response(200, json=sheets)
        if call.endswith("finish"):
            runs.append({"id": args["p_run"], "status": args["p_status"], "result": args["p_result"]})
            return httpx.Response(204)
        if call.endswith("workspace"):
            return httpx.Response(200, json={"drafts": runs})
        if call.endswith("approve"):
            runs[0]["status"] = "approved"
            return httpx.Response(204)
        raise AssertionError(call)

    def groq(request):
        payload = json.loads(request.content)
        assert "Supplier A" not in request.content.decode()
        assert "TEA100" not in request.content.decode()
        name = payload["tools"][0]["function"]["name"]
        calls.append(name)
        if mode == "busy":
            return httpx.Response(429, json={"internal": "provider details"})
        if mode == "unexpected_tool":
            name = "prepare_draft"
        return httpx.Response(200, json={"choices": [{"message": {"tool_calls": [
            {"id": str(len(calls)), "type": "function", "function": {"name": name, "arguments": "{}"}}
        ]}}], "usage": None if mode == "draft" else {}})

    settings = Settings(supabase_url="https://db.example.test", supabase_key="publishable",
                        groq_api_key="local-test", research_signing_key="test-only" * 4)
    app = create_app(settings, transport=httpx.MockTransport(database), research_transport=httpx.MockTransport(groq))
    headers = {"Authorization": "Bearer test-caller"}
    with TestClient(app) as client:
        for name, row in [("A.csv", FIRST), ("B.csv", SECOND)]:
            assert client.post(PATH + "/sheets", json={"name": name, "payload": encoded(row)}, headers=headers).status_code == 201
        criteria = {"query": "black tea", "requested_packs": 100, "budget_minor": 2_000_000 if mode == "no_fit" else 3_000_000}
        if mode != "clarify":
            criteria["product_code"] = "TEA100"
        if mode == "unit_cost":
            criteria["objective"] = "lowest_unit_cost"
        response = client.post(PATH + "/runs", json=criteria, headers=headers)
        if mode in {"busy", "unexpected_tool"}:
            assert response.status_code == (429 if mode == "busy" else 502)
            assert "provider details" not in response.text
            assert calls == ["retrieve_offers"]
            assert runs == [{"id": RUN, "status": "failed", "result": None}]
            return
        assert response.status_code == 201, response.text
        result = response.json()["result"]
        assert calls == result["trace"]
        if mode in {"draft", "unit_cost"}:
            expected = [2600000, 2592000] if mode == "unit_cost" else [2592000, 2600000]
            assert [offer["order"]["total_minor"] for offer in result["offers"]] == expected
            assert result["offers"][0]["sheet"] == ("B.csv" if mode == "unit_cost" else "A.csv")
            assert client.put(PATH + f"/runs/{RUN}/approval", headers=headers).status_code == 204
            assert client.get(PATH, headers=headers).json()["drafts"][0]["status"] == "approved"
        else:
            assert not any(offer["order"] for offer in result["offers"])
            if mode == "clarify":
                assert result["candidates"] == [{"code": "TEA100", "product": "Black tea 100 g"}]
        runs[0]["result"]["data"]["outcome"] = "tampered"
        assert client.get(PATH, headers=headers).json()["drafts"] == []


@pytest.mark.parametrize("name,content,reserved", [
    ("empty.csv", (HEADER + "\n").encode(), True),
    ("corrupt.pdf", b"%PDF-1.7\n", True),
    ("unsupported.txt", b"ordinary text", False),
    ("oversized.csv", b"a" * (MAX_FILE + 1), True),
])
def test_sheet_rejections_never_embed_or_write(monkeypatch, name, content, reserved):
    commands = []

    def database(request):
        commands.append(request.url.path.rsplit("/", 1)[-1])
        assert commands[-1] == "marketplace_research_reserve"
        return httpx.Response(200, json=RUN)

    async def embed(_texts):
        pytest.fail("Invalid documents must not be embedded.")

    monkeypatch.setattr("saudamart.routes.research.embed", embed)
    settings = Settings(supabase_url="https://db.example.test", supabase_key="publishable")
    with TestClient(create_app(settings, transport=httpx.MockTransport(database))) as client:
        response = client.post(PATH + "/sheets", headers={"Authorization": "Bearer test-caller"},
                               json={"name": name, "payload": base64.b64encode(content).decode()})
    assert response.status_code == 422
    assert commands == (["marketplace_research_reserve"] if reserved else [])


def test_sheet_parsing_shares_the_research_concurrency_limit(monkeypatch):
    settings = Settings(supabase_url="https://db.example.test", supabase_key="publishable")
    app = create_app(settings, transport=httpx.MockTransport(lambda _: httpx.Response(200, json=RUN)))

    def parse(name, payload):
        assert app.state.research_slots.locked(), "Parsing must hold a research semaphore slot."
        return parse_sheet(name, payload)

    async def embed(texts):
        assert app.state.research_slots.locked()
        return ["[1,0]"] * len(texts)

    monkeypatch.setattr("saudamart.routes.research.parse_sheet", parse)
    monkeypatch.setattr("saudamart.routes.research.embed", embed)
    with TestClient(app) as client:
        app.state.research_slots = asyncio.Semaphore(1)
        response = client.post(PATH + "/sheets", headers={"Authorization": "Bearer test-caller"},
                               json={"name": "offers.csv", "payload": encoded(FIRST)})
        assert response.status_code == 201
        assert not app.state.research_slots.locked()
