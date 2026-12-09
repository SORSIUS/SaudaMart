import html
import json
import os
import re
import time
from pathlib import Path
from urllib.parse import urlparse
from urllib.request import urlopen

from business_flows import business_journey, personal_stock
from playwright.sync_api import expect, sync_playwright

WEB = os.getenv("SAUDAMART_WEB_URL", "http://127.0.0.1:5173")
MAIL = os.getenv("SAUDAMART_MAILPIT_URL", "http://127.0.0.1:54324")
AXE = os.getenv("SAUDAMART_AXE_SCRIPT")
WEB_DIST = os.getenv("SAUDAMART_WEB_DIST")
SCREENSHOT = os.getenv("SAUDAMART_SCREENSHOT")
for address in (WEB, MAIL):
    assert urlparse(address).hostname in ("localhost", "127.0.0.1", "::1"), "Use a disposable local stack."
PASSWORD = "Safe-test-password-2026"
STAMP = str(int(time.time()))
EMAIL = f"auth-{STAMP}@example.com"


def new_context(browser, **options):
    context = browser.new_context(**options)
    if AXE:
        context.add_init_script(path=AXE)
    if WEB_DIST:
        output = Path(WEB_DIST).resolve()

        def serve_build(route):
            path = urlparse(route.request.url).path.removeprefix("/")
            asset = (output / (path or "index.html")).resolve()
            if asset.is_relative_to(output) and asset.is_file():
                route.fulfill(path=str(asset))
            else:
                route.fulfill(status=404)

        context.route(f"{WEB}/**", serve_build)
        context.route("http://localhost:5173/**", serve_build)
        marketplace = os.environ["SAUDAMART_MARKETPLACE_API_URL"]
        assert urlparse(marketplace).hostname in ("localhost", "127.0.0.1", "::1")

        def forward_marketplace(route):
            path = urlparse(route.request.url).path
            route.fulfill(response=route.fetch(url=marketplace + path, max_redirects=0))

        context.route("**/v1/marketplace/**", forward_marketplace)
        api = os.environ["SAUDAMART_SUPABASE_URL"]
        assert urlparse(api).hostname in ("localhost", "127.0.0.1", "::1")

        def forward_api(route):
            response = route.fetch(max_redirects=0)
            route.fulfill(response=response)

        context.route(f"{api}/**", forward_api)
    return context


def email_message(address, subject):
    for _ in range(30):
        with urlopen(f"{MAIL}/api/v1/messages", timeout=5) as response:
            entries = json.load(response)["messages"]
        for entry in entries:
            if subject in entry["Subject"] and any(item["Address"] == address for item in entry["To"]):
                with urlopen(f"{MAIL}/api/v1/message/{entry['ID']}", timeout=5) as response:
                    return json.load(response)
        time.sleep(0.5)
    raise AssertionError("Email not received")


def register(page, address):
    page.goto(WEB)
    page.get_by_role("button", name="Create an account", exact=True).click()
    page.get_by_label("Display name", exact=True).fill("Test user")
    page.get_by_label("Email", exact=True).fill(address)
    page.get_by_label("Password", exact=True).fill(PASSWORD)
    page.get_by_label("Confirm password", exact=True).fill(PASSWORD)
    page.get_by_role("button", name="Create account", exact=True).click()
    expect(page.get_by_text("Check your email", exact=False)).to_be_visible()
    message = email_message(address, "Confirm")
    link = re.search(r'href="([^"]+)"', message["HTML"]).group(1)
    try:
        page.goto(html.unescape(link), wait_until="domcontentloaded")
    except Exception:
        # A redirect may navigate concurrently with the initial verify request.
        if 'localhost' not in page.url and '127.0.0.1' not in page.url:
            raise


def sign_in(page, address, password=PASSWORD):
    page.goto(WEB)
    page.get_by_label("Email", exact=True).fill(address)
    page.get_by_label("Password", exact=True).fill(password)
    page.get_by_role("button", name="Sign in", exact=True).click()
    expect(page.get_by_role("heading", name="Your businesses")).to_be_visible()



with sync_playwright() as playwright:
    browser = playwright.chromium.launch(executable_path=os.getenv("SAUDAMART_CHROMIUM"))
    onboarding = new_context(browser)
    register(onboarding.new_page(), EMAIL)
    onboarding.close()

    desktop = new_context(browser).new_page()
    mobile = new_context(browser, viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True).new_page()
    for page in (desktop, mobile):
        sign_in(page, EMAIL)
        assert page.evaluate("document.documentElement.scrollWidth === innerWidth")
        if AXE:
            violations = page.evaluate("async () => (await axe.run()).violations.map(v => [v.id, v.impact])")
            assert not violations, f"Accessibility violations at {page.viewport_size}: {violations}"

    employee_email = f"staff-{STAMP}@example.com"
    staff_signup = new_context(browser)
    register(staff_signup.new_page(), employee_email)
    staff_signup.close()
    staff_context = new_context(browser, viewport={"width": 390, "height": 844})
    employee = staff_context.new_page()
    sign_in(employee, employee_email)
    business_journey(desktop, employee, employee_email)
    staff_context.close()
    if AXE:
        violations = desktop.evaluate("async () => (await axe.run()).violations.map(v => [v.id, v.impact])")
        assert not violations, f"Accessibility violations in the populated Business desk: {violations}"
    personal_stock(desktop)
    desktop.get_by_role("link", name="Business desk").click()
    if SCREENSHOT:
        desktop.screenshot(path=SCREENSHOT, full_page=True)
    keyboard = new_context(browser).new_page()
    keyboard.goto(WEB)
    if WEB_DIST:
        csp = keyboard.locator('meta[http-equiv="Content-Security-Policy"]').get_attribute("content")
        assert "script-src 'self'" in csp and "object-src 'none'" in csp
        assert keyboard.locator('meta[name="referrer"]').get_attribute("content") == "no-referrer"
    expect(keyboard.get_by_label("Email", exact=True)).to_be_visible()
    keyboard.keyboard.press("Tab")
    expect(keyboard.get_by_label("Email", exact=True)).to_be_focused()
    keyboard.keyboard.press("Tab")
    expect(keyboard.get_by_label("Password", exact=True)).to_be_focused()

    mobile.get_by_role("button", name="Sign out", exact=True).click()
    expect(desktop.get_by_role("button", name="Sign out", exact=True)).to_be_visible()
    mobile.get_by_role("button", name="Forgot password?").click()
    mobile.get_by_label("Email", exact=True).fill(EMAIL)
    mobile.get_by_role("button", name="Send reset code").click()
    message = email_message(EMAIL, "Reset")
    code = re.search(r"<strong>(\d+)</strong>", message["HTML"]).group(1)
    mobile.get_by_label("Email code").fill(code)
    new_password = PASSWORD + "-changed"
    mobile.get_by_label("New password").fill(new_password)
    mobile.get_by_role("button", name="Set password").click()
    expect(mobile.get_by_text("Password updated", exact=False)).to_be_visible()
    sign_in(mobile, EMAIL, new_password)
    expect(mobile.get_by_role("heading", name="Anwar Traders")).to_be_visible()
    mobile.get_by_role("button", name="Sign out", exact=True).click()
    expect(mobile.get_by_role("heading", name="Anwar Traders")).to_have_count(0)
    sign_in(mobile, employee_email)
    expect(mobile.get_by_text("You have no business memberships yet.")).to_be_visible()
    expect(mobile.get_by_role("heading", name="Anwar Traders")).to_have_count(0)
    mobile.reload()
    expect(mobile.get_by_text("You have no business memberships yet.")).to_be_visible()
    expect(desktop.get_by_role("heading", name="Anwar Traders")).to_be_visible()
    print("Browser checks passed for signup, recovery, owner and staff workflows, stock movements and navigation.")
    browser.close()
