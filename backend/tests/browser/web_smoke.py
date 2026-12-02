import html
import json
import os
import re
import time
from pathlib import Path
from urllib.parse import urlparse
from urllib.request import urlopen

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
OWNER = f"owner-{STAMP}@example.com"
MEMBER = f"member-{STAMP}@example.com"


def new_context(browser, **options):
    context = browser.new_context(**options)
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
    expect(page.get_by_role("heading", name="Your schemes")).to_be_visible()


with sync_playwright() as playwright:
    browser = playwright.chromium.launch(executable_path=os.getenv("SAUDAMART_CHROMIUM"))
    for address in (OWNER, MEMBER):
        onboard = new_context(browser)
        register(onboard.new_page(), address)
        onboard.close()

    owner = new_context(browser, permissions=["clipboard-read", "clipboard-write"]).new_page()
    member = new_context(browser, viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True).new_page()
    sign_in(owner, OWNER)
    owner.get_by_label("Scheme name").fill("QA committee")
    owner.get_by_label("Contribution per round (PKR)").fill("1500.25")
    owner.get_by_role("heading", name="Create a scheme").locator("..").get_by_label("Your display name").fill("Organizer")
    owner.get_by_role("button", name="Create scheme").click()
    selected = owner.get_by_role("button", name=re.compile(r"^QA committee"))
    expect(selected).to_have_attribute("aria-pressed", "true")
    expect(owner.get_by_role("heading", name="QA committee", exact=True)).to_be_visible()
    owner.get_by_role("button", name="Generate invitation").click()
    code = owner.locator("code").inner_text()

    owner.get_by_role("button", name="Copy invitation code").click()
    expect(owner.get_by_text("Invitation code copied.")).to_be_visible()
    assert owner.evaluate("navigator.clipboard.readText()") == code
    sign_in(member, MEMBER)
    expect(member.get_by_role("button", name=re.compile(r"^QA committee"))).to_have_count(0)
    member.get_by_label("Invitation code").fill(code)
    member.get_by_role("heading", name="Join a scheme").locator("..").get_by_label("Your display name").fill("Participant")
    member.get_by_role("button", name="Join scheme").click()
    member.get_by_role("button", name=re.compile(r"^QA committee")).click()
    expect(member.get_by_text("Participant (member)")).to_be_visible()
    expect(member.get_by_role("button", name="Generate invitation")).to_have_count(0)

    owner.get_by_role("button", name="Generate invitation").click()
    owner.once("dialog", lambda dialog: dialog.accept())
    owner.get_by_role("button", name="Revoke unused invitations").click()
    expect(owner.get_by_text("Unused invitations revoked.")).to_be_visible()
    owner.get_by_role("button", name="Refresh members").click()
    owner.get_by_label("Due date").fill("2026-12-20")
    owner.get_by_role("button", name="Open round").click()
    expect(owner.get_by_text("0/2 paid", exact=False)).to_be_visible()
    member.evaluate("window.dispatchEvent(new Event('focus'))")
    dues = member.get_by_role("heading", name="Your outstanding contributions").locator("..")
    expect(dues.get_by_text(re.compile(r"1,500\.25.*Due 2026-12-20"))).to_be_visible()
    owner.get_by_role("button", name="Record contribution").first.click()
    expect(owner.get_by_text("Recorded by Organizer", exact=False)).to_be_visible()
    owner.once("dialog", lambda dialog: dialog.accept())
    owner.get_by_role("button", name="Undo contribution").click()
    expect(owner.get_by_text("Corrected by Organizer", exact=False)).to_be_visible()
    expect(owner.get_by_text("0/2 paid", exact=False)).to_be_visible()
    owner.get_by_role("button", name="Record contribution").first.click()
    expect(owner.get_by_text("1/2 paid", exact=False)).to_be_visible()
    owner.get_by_role("button", name="Record contribution").click()
    expect(owner.get_by_text("2/2 paid", exact=False)).to_be_visible()
    owner.once("dialog", lambda dialog: dialog.accept())
    owner.get_by_role("button", name="Record payout to Participant").click()
    expect(owner.get_by_text(re.compile(r"^Paid out .*3,000\.50 to Participant$"))).to_be_visible()
    member.get_by_role("button", name="Refresh ledger").click()
    expect(member.get_by_text(re.compile(r"^Paid out .*3,000\.50 to Participant$"))).to_be_visible()

    member.get_by_label("Show paid-out rounds").uncheck()
    expect(member.get_by_text("All rounds have paid out.")).to_be_visible()
    assert member.evaluate("document.documentElement.scrollWidth === innerWidth")
    member.get_by_label("Show paid-out rounds").check()

    if SCREENSHOT:
        owner.screenshot(path=SCREENSHOT, full_page=True)
    if AXE:
        for tab in (owner, member):
            tab.add_script_tag(path=AXE)
            violations = tab.evaluate("async () => (await axe.run()).violations.map(v => [v.id, v.impact])")
            assert not violations, f"Accessibility violations at {tab.viewport_size}: {violations}"
            print(f"No axe violations at {tab.viewport_size}", flush=True)
    member.get_by_role("button", name="Sign out", exact=True).click()
    keyboard = new_context(browser).new_page()
    keyboard.goto(WEB)
    expect(keyboard.get_by_label("Email", exact=True)).to_be_visible()
    keyboard.keyboard.press("Tab")
    expect(keyboard.get_by_label("Email", exact=True)).to_be_focused()
    keyboard.keyboard.press("Tab")
    expect(keyboard.get_by_label("Password", exact=True)).to_be_focused()
    print("Live browser ledger and 390px layout checks passed.", flush=True)
    member.get_by_role("button", name="Forgot password?").click()
    member.get_by_label("Email", exact=True).fill(MEMBER)
    member.get_by_role("button", name="Send reset code").click()
    message = email_message(MEMBER, "Reset")
    code = re.search(r"<strong>(\d+)</strong>", message["HTML"]).group(1)
    member.get_by_label("Email code").fill(code)
    member.get_by_label("New password").fill(PASSWORD + "-changed")
    member.get_by_role("button", name="Set password").click()
    expect(member.get_by_text("Password updated", exact=False)).to_be_visible()
    sign_in(member, MEMBER, PASSWORD + "-changed")
    expect(member.get_by_role("button", name=re.compile(r"^QA committee"))).to_be_visible()
    print("Browser smoke passed: verified signup, independent sessions, isolation, invitation, contribution, payout and password recovery.")
    browser.close()
