from playwright.sync_api import expect


def business_journey(owner, staff, staff_email):
    owner.get_by_label("Registered business name").fill("Anwar Trading Company")
    owner.get_by_label("Public shop name").fill("Anwar Traders")
    owner.get_by_role("button", name="Create business", exact=True).click()
    expect(owner.get_by_role("heading", name="Anwar Traders")).to_be_visible()
    owner.get_by_text("Add a location", exact=True).click()
    owner.get_by_label("Branch name").fill("Market Road")
    owner.get_by_label("Dispatch area").fill("Lahore")
    owner.get_by_role("button", name="Save location").click()
    expect(owner.get_by_text("Market Road", exact=True)).to_be_visible()
    owner.get_by_text("Manage location drafts", exact=True).click()
    owner.get_by_label("Canonical product code").fill("TEA100")
    owner.get_by_label("Your stock code").fill("ANWAR-TEA")
    owner.get_by_role("button", name="Save catalog draft").click()
    expect(owner.get_by_text("Loose leaf tea · 100 g", exact=True)).to_be_visible()
    owner.get_by_text("Bulk terms for ANWAR-TEA", exact=True).click()
    for label, value in [("Packs per carton", "10"), ("Carton price (PKR)", "2600"),
                         ("Buy cartons for promotion", "10"), ("Free cartons per promotion", "1")]:
        owner.get_by_label(label, exact=True).fill(value)
    owner.get_by_role("button", name="Save bulk terms").click()
    expect(owner.get_by_text("Saved revision 1", exact=True)).to_be_visible()
    owner.get_by_text("Estimate delivered order", exact=True).click()
    for label, value in [("Requested packs", "100"), ("Available cartons", "11"),
                         ("Delivery charge (PKR)", "100"), ("Budget (PKR)", "30000")]:
        owner.get_by_label(label, exact=True).fill(value)
    owner.get_by_role("button", name="Calculate estimate").click()
    expect(owner.get_by_text("10 paid cartons · 1 free carton · 110 packs")).to_be_visible()
    expect(owner.get_by_text("26,100.00 delivered", exact=False)).to_be_visible()
    owner.get_by_role("button", name="Request seller review").click()
    expect(owner.get_by_text("pending", exact=True)).to_be_visible()
    owner.get_by_text("Manage team access").click()
    owner.get_by_label("Staff email").fill(staff_email)
    owner.get_by_label("Staff role").select_option("stock_clerk")
    owner.get_by_role("button", name="Generate invitation").click()
    expect(owner.locator(".invite-code code")).to_be_visible()
    code = owner.locator(".invite-code code").inner_text()

    staff.get_by_text("Join with an invitation", exact=True).click()
    staff.get_by_label("Invitation code").fill(code)
    staff.get_by_role("button", name="Join business", exact=True).click()
    expect(staff.get_by_role("heading", name="Anwar Traders")).to_be_visible()
    expect(staff.get_by_text("Your owner can assign you a branch.")).to_be_visible()
    expect(staff.get_by_text("Manage team access")).to_have_count(0)

    owner.reload()
    owner.get_by_text("Manage team access").click()
    owner.get_by_label("Branch for", exact=False).select_option(label="Market Road")
    owner.get_by_role("button", name="Grant branch access").click()
    expect(owner.get_by_text("Branches · Market Road")).to_be_visible()
    staff.reload()
    expect(staff.get_by_text("Market Road", exact=True)).to_be_visible()
    owner.get_by_text("Remove Test user", exact=True).click()
    owner.get_by_role("button", name="Confirm removal").click()
    expect(owner.get_by_text("Remove Test user", exact=True)).to_have_count(0)
    staff.reload()
    expect(staff.get_by_text("You have no business memberships yet.")).to_be_visible()
    return owner


def personal_stock(page):
    page.get_by_role("link", name="Inventory", exact=True).click()
    page.get_by_role("button", name="Add product").click()
    for label, value in [("Product name", "Loose leaf tea"), ("Product code (optional)", "TEA-100"),
                         ("Unit price (PKR)", "240.50"), ("Low-stock threshold", "2"),
                         ("Unit (e.g. cartons)", "packs"), ("Opening stock", "5")]:
        page.get_by_label(label, exact=True).fill(value)
    page.get_by_role("button", name="Save product").click()
    product = page.get_by_role("article").filter(has_text="TEA-100")
    expect(product.get_by_text("5 packs in stock")).to_be_visible()
    expect(product.get_by_text("240.50", exact=False)).to_be_visible()
    for direction, balance in [("Stock in", 8), ("Stock out", 5)]:
        product.get_by_role("button", name="Adjust stock").click()
        product.get_by_label("Stock quantity").fill("3")
        product.get_by_role("button", name=direction, exact=True).click()
        expect(product.get_by_text(f"{balance} packs in stock")).to_be_visible()
    page.get_by_role("link", name="Savings ledger").click()
    expect(page.get_by_role("heading", name="Your schemes")).to_be_visible()
    page.go_back()
    expect(page.get_by_role("heading", name="Inventory", exact=True)).to_be_visible()
