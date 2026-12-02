"""Browser smoke using a production build, the FastAPI app and disposable service fixtures."""

import base64
import json
import os
import re
from pathlib import Path
from urllib.parse import parse_qs, urlparse

import httpx
from fastapi.testclient import TestClient
from playwright.sync_api import expect, sync_playwright

from saudamart.create_app import create_app
from saudamart.Settings import Settings


WEB = "http://127.0.0.1:55110"
SUPABASE = "http://127.0.0.1:55431"
ASSISTANT = "http://127.0.0.1:55111"
DIST = Path(os.environ["SAUDAMART_BROWSER_DIST"]).resolve()
SCHEME = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb"
SECOND_SCHEME = "dddddddd-dddd-4ddd-8ddd-dddddddddddd"
USER = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"
EMAIL = "browser-test@example.test"
STOCK_ITEM = "cccccccc-cccc-4ccc-8ccc-cccccccccccc"
head = base64.urlsafe_b64encode(b'{"alg":"HS256","typ":"JWT"}').decode().rstrip("=")
body = base64.urlsafe_b64encode(json.dumps({"sub": USER, "aud": "authenticated"}).encode()).decode().rstrip("=")
TOKEN = f"{head}.{body}.Rml4dHVyZQ"
ROUND = {"round_no": 1, "due_date": "2026-12-20", "contribution_amount": 1500.25}
RECORDED = {"recorded_by": USER, "recorded_at": "2026-12-19T12:00:00Z", "amount": 1500.25}
CORS = {"Access-Control-Allow-Origin": WEB, "Access-Control-Allow-Headers": "*",
        "Access-Control-Allow-Methods": "GET, POST, OPTIONS"}


def provider_fixture(request):
    if request.url.host == "database.test":
        assert request.headers["authorization"] == f"Bearer {TOKEN}"
        assert json.loads(request.content) == {"p_scheme": SCHEME}
        return httpx.Response(200, json={"currency": "PKR", "rounds": [{
            **ROUND, "paid": 0, "participants": 1, "payout_amount": None,
        }]})
    payload = json.loads(request.content)
    if "tools" in payload:
        name = payload["tools"][0]["function"]["name"]
        message = {"tool_calls": [{
            "id": name, "type": "function", "function": {"name": name, "arguments": "{}"},
        }]}
    else:
        evidence = json.loads(payload["messages"][-1]["content"])
        assert evidence["review"]["outstanding"] == "1500.25"
        assert evidence["guide_passages"]
        message = {"content": "Record the remaining contribution. See Collecting contributions."}
    return httpx.Response(200, json={"choices": [{"message": message}]})


def static_file(route):
    file = (DIST / (urlparse(route.request.url).path.removeprefix("/") or "index.html")).resolve()
    if file.is_relative_to(DIST) and file.is_file():
        route.fulfill(path=str(file))
    else:
        route.fulfill(status=404)


def supabase_fixture(route, stock):
    request = route.request
    path = urlparse(request.url)
    if request.method == "OPTIONS":
        route.fulfill(status=204, headers=CORS)
        return
    if path.path == "/auth/v1/token" and request.method == "POST":
        assert request.post_data_json["email"] == EMAIL
        result = {
            "access_token": TOKEN, "refresh_token": "test-refresh", "expires_in": 3600,
            "token_type": "bearer",
            "user": {"id": USER, "email": EMAIL, "aud": "authenticated",
                     "app_metadata": {}, "user_metadata": {}, "created_at": "2026-11-30T00:00:00Z"},
        }
    elif path.path == "/auth/v1/logout":
        assert request.headers["authorization"] == f"Bearer {TOKEN}"
        route.fulfill(status=204, headers=CORS)
        return
    elif path.path == "/rest/v1/stock_items":
        assert request.headers["authorization"] == f"Bearer {TOKEN}"
        if request.method == "GET":
            assert parse_qs(path.query)["owner_id"] == [f"eq.{USER}"]
            result = list(stock.values())
        elif request.method == "POST":
            product = request.post_data_json
            assert product == {"name": "Tea", "code": "001-TEA", "unit_price": 450.25,
                               "low_stock": 2, "unit": "cartons", "quantity": 5, "owner_id": USER}
            stock[STOCK_ITEM] = {**product, "id": STOCK_ITEM, "stock_revision": 0}
            route.fulfill(status=201, headers=CORS)
            return
        else:
            assert request.method == "PATCH"
            assert parse_qs(path.query)["id"] == [f"eq.{STOCK_ITEM}"]
            assert request.post_data_json == {"name": "Tea", "code": "001-TEA", "unit_price": 455.50, "low_stock": 2}
            stock[STOCK_ITEM].update(request.post_data_json)
            result = {"id": STOCK_ITEM}
    elif path.path == "/rest/v1/rpc/adjust_stock":
        assert request.headers["authorization"] == f"Bearer {TOKEN}"
        action = request.post_data_json
        item = stock[STOCK_ITEM]
        assert action["p_item"] == STOCK_ITEM and action["p_revision"] == item["stock_revision"]
        item["quantity"] += action["p_delta"]
        item["stock_revision"] += 1
        result = None
    else:
        assert request.headers["authorization"] == f"Bearer {TOKEN}"
        if path.path != "/rest/v1/schemes":
            assert parse_qs(path.query)["scheme_id"] in ([f"eq.{SCHEME}"], [f"eq.{SECOND_SCHEME}"])
        responses = {
            "/rest/v1/schemes": [
                {"id": SCHEME, "name": "Maple committee", "currency": "PKR", "contribution_amount": 1500.25},
                {"id": SECOND_SCHEME, "name": "Garden committee", "currency": "PKR", "contribution_amount": 1500.25},
            ],
            "/rest/v1/scheme_members": [{"user_id": USER, "display_name": "Organizer", "role": "owner"}],
            "/rest/v1/rounds": [
                {**ROUND, "round_members": [{"member_id": USER}], "payments": [],
                 "payouts": [], "contribution_corrections": []},
                {**ROUND, "round_no": 2, "round_members": [{"member_id": USER}],
                 "payments": [{**RECORDED, "member_id": USER, "entry_id": "payment-2"}],
                 "payouts": [{**RECORDED, "recipient_id": USER}], "contribution_corrections": []},
            ],
        }
        result = responses[path.path]
    route.fulfill(status=200, headers=CORS, json=result)


def check_inventory(page):
    page.get_by_role("button", name="Inventory", exact=True).click()
    inventory = page.get_by_role("region", name="Inventory")
    expect(inventory.get_by_text("No products yet.")).to_be_visible()
    inventory.get_by_role("button", name="Add product").click()
    for label, value in {
        "Product name": "Tea", "Product code (optional)": "001-TEA", "Unit price (PKR)": "450.25",
        "Low-stock threshold": "2", "Unit (e.g. cartons)": "cartons", "Opening stock": "5"
    }.items():
        inventory.get_by_label(label, exact=True).fill(value)
    inventory.get_by_role("button", name="Save product").click()
    expect(inventory.get_by_text("5 cartons in stock")).to_be_visible()
    expect(inventory.get_by_text(re.compile(r"Unit price .*450\.25"))).to_be_visible()
    search = inventory.get_by_role("searchbox")
    search.fill("missing")
    expect(inventory.get_by_text("No products match your search.")).to_be_visible()
    search.fill("001-tea")
    expect(inventory.get_by_text("Code 001-TEA")).to_be_visible()
    inventory.get_by_role("button", name="Edit product").click()
    inventory.get_by_label("Unit price (PKR)").fill("455.50")
    inventory.get_by_role("button", name="Save product").click()
    expect(inventory.get_by_text(re.compile(r"Unit price .*455\.50"))).to_be_visible()
    restock = inventory.get_by_role("button", name=re.compile(r"^Needs restock"))
    expect(restock).to_have_text(re.compile(r"Needs restock\s*0"))
    for button, amount, remaining in [("Stock out", "3", "2"), ("Stock in", "5", "7")]:
        inventory.get_by_role("button", name="Adjust stock").click()
        inventory.get_by_label("Stock quantity").fill(amount)
        inventory.get_by_role("button", name=button).click()
        expect(inventory.get_by_text(f"{remaining} cartons in stock")).to_be_visible()
        if remaining == "2":
            expect(inventory.get_by_text("Low stock", exact=True)).to_be_visible()
            expect(restock).to_have_text(re.compile(r"Needs restock\s*1"))
        else:
            expect(inventory.get_by_text("Low stock", exact=True)).to_have_count(0)
    search.clear()
    restock.click()
    expect(restock).to_have_attribute("aria-pressed", "true")
    expect(inventory.get_by_text("No products need restocking.")).to_be_visible()
    restock.click()
    expect(inventory.get_by_text("7 cartons in stock")).to_be_visible()
    assert page.evaluate("document.documentElement.scrollWidth <= window.innerWidth")


def check_workspace(browser, api, width):
    def forward_assistant(route):
        request = route.request
        if request.method == "OPTIONS":
            result = api.options("/v1/assistant", headers={
                "Origin": WEB, "Access-Control-Request-Method": "POST",
                "Access-Control-Request-Headers": "authorization,content-type",
            })
        else:
            payload = request.post_data_json
            assert payload["scheme_id"] == SCHEME and payload["review_latest"] is True
            result = api.post("/v1/assistant", headers={
                "Origin": WEB, "Authorization": request.headers["authorization"],
            }, json=payload)
        assert result.headers.get("access-control-allow-origin") == WEB
        route.fulfill(status=result.status_code, headers=dict(result.headers), body=result.content)

    context = browser.new_context(viewport={"width": width, "height": 900})
    context.route(f"{WEB}/**", static_file)
    stock = {}
    context.route(f"{SUPABASE}/**", lambda route: supabase_fixture(route, stock))
    context.route(f"{ASSISTANT}/**", forward_assistant)
    page = context.new_page()
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.goto(WEB)
    expect(page.get_by_role("heading", name="Sign in", exact=True)).to_be_visible()
    screenshot_dir = os.getenv("SAUDAMART_BROWSER_SCREENSHOTS")
    if screenshot_dir:
        if width > 760:
            page.locator(".auth-image").evaluate("(image) => image.decode()")
        page.screenshot(path=str(Path(screenshot_dir) / f"sign-in-{width}.png"), full_page=True)
    page.get_by_label("Email", exact=True).fill(EMAIL)
    page.get_by_label("Password", exact=True).fill("Fixture-password-only")
    page.get_by_role("button", name="Sign in", exact=True).click()
    expect(page.get_by_role("heading", name="Maple committee")).to_be_visible()
    expect(page.get_by_role("progressbar", name="Contributions recorded for round 1")).to_have_attribute("value", "0")
    expect(page.get_by_text("0/1 paid", exact=False)).to_be_visible()
    ledger = page.get_by_role("heading", name="My Ledger").locator("..")
    expect(ledger.get_by_text("Payouts received")).to_be_visible()
    expect(ledger.locator("dd")).to_have_text([re.compile(r"1,500\.25")] * 3)
    expect(ledger.get_by_text("Due 2026-12-20", exact=False)).to_be_visible()
    ledger.get_by_text("Payment history", exact=True).click()
    expect(ledger.get_by_text("Contribution · Round 2", exact=False)).to_be_visible()
    expect(ledger.get_by_text("Payout · Round 2", exact=False)).to_be_visible()
    page.get_by_role("link", name="Assistant", exact=True).click()
    result = page.get_by_role("region", name="Ledger assistant result")
    page.get_by_role("button", name="Review latest round").click()
    expect(result.get_by_role("heading", name="Round 1 review")).to_be_visible(timeout=15_000)
    expect(result.get_by_text("1,500.25", exact=False)).to_be_visible()
    result.locator("summary").click()
    expect(result.get_by_role("heading", name="Collecting contributions")).to_be_visible()
    assert page.evaluate("document.documentElement.scrollWidth <= window.innerWidth")
    if axe := os.getenv("SAUDAMART_AXE_SCRIPT"):
        page.add_script_tag(path=axe)
        violations = page.evaluate("async () => (await axe.run()).violations.map(v => v.id)")
        assert not violations, violations
    if screenshot_dir:
        page.evaluate("window.scrollTo(0, 0)")
        page.screenshot(path=str(Path(screenshot_dir) / f"workspace-{width}.png"), full_page=True)
    page.get_by_role("button", name=re.compile(r"^Garden committee")).click()
    expect(page.get_by_role("heading", name="Garden committee")).to_be_visible()
    check_inventory(page)
    if screenshot_dir:
        page.screenshot(path=str(Path(screenshot_dir) / f"inventory-{width}.png"), full_page=True)
    if axe := os.getenv("SAUDAMART_AXE_SCRIPT"):
        violations = page.evaluate("async () => (await axe.run()).violations.map(v => v.id)")
        assert not violations, violations
    page.get_by_role("button", name="Savings ledger", exact=True).click()
    expect(page.get_by_role("heading", name="Garden committee")).to_be_visible()
    page.get_by_role("button", name="Sign out", exact=True).click()
    expect(page.get_by_role("heading", name="Sign in", exact=True)).to_be_visible()
    assert not errors, errors
    context.close()


if __name__ == "__main__":
    settings = Settings(
        supabase_url="https://database.test", supabase_key="test-publishable", groq_key="fixture", origins=WEB,
    )
    with TestClient(create_app(settings, httpx.MockTransport(provider_fixture))) as api, sync_playwright() as playwright:
        browser = playwright.chromium.launch(executable_path=os.getenv("SAUDAMART_CHROMIUM"))
        for viewport in (1280, 390):
            check_workspace(browser, api, viewport)
        browser.close()
    print("Browser contract passed at 1280px and 390px, including stock, FastAPI review, and vector citations.")
