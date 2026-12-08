# SaudaMart web delivery

## Roadmap

1. Refresh the account entry and preserve recovery, inventory and ledger access.
2. Connect business registration, branch access, invitations and verification to FastAPI.
3. Exercise owner and staff journeys against disposable services, including narrow screens and access changes.
4. Build sellable catalog and delivery terms before exposing shopping, reservation or checkout controls.

## Design decisions

The desktop sign-in pairs a quiet shop desk photograph with a compact form. On narrow screens the photograph yields to the fields. Business work uses an index of workspaces, ruled lists and short action forms. The paper, dark green and terracotta palette works without remote fonts or image services.

- Faire gives retailers and sellers distinct tasks and uses serif display type above a practical navigation bar. Reviewed the live site at desktop width. [Faire](https://www.faire.com/)
- Mobbin separates account creation and onboarding flows. The retail ordering case study on Behance prioritizes operational information. Both informed the decision to keep business setup separate from personal stock. [Mobbin](https://mobbin.com/explore/web) · [Wholesale ordering case study](https://www.behance.net/gallery/239701655/B2B-Wholesale-Ordering-App-for-Retailer-Shop-%28MVP%29)
- Reviewed wholesale and typography gallery indexes on Dribbble and SiteInspire and indexed food examples on Land-book. Awwwards and Godly pages could not be inspected reliably. Motion decisions are original. [Dribbble](https://dribbble.com/tags/wholesale) · [SiteInspire](https://www.siteinspire.com/) · [Land-book](https://land-book.com/design/website/food-and-drinks)

## Verification

December 8, 2026. Web typecheck and production build passed. Chrome and Edge exercised sign-in, registration and recovery form navigation at 320, 768 and 1440 CSS pixels, including keyboard entry and horizontal overflow checks. Desktop and phone screenshots were inspected. Request logs confirmed that the 101 kB sign-in photograph loads only at desktop widths. Email delivery was outside this layout check.

The Business desk uses the signed-in account's FastAPI session. The owner-only roster includes pending invitation metadata and assigned branches. Review decisions remain limited to assigned platform reviewers. Local verification includes 30 Python and three database tests. GitHub Actions runs the owner and employee browser journey against disposable Supabase and Mailpit. The pricing module now calculates the smallest qualifying whole-carton order within stock and delivered budget. Six regression cases cover the original tea offer, minimums and promotional boundaries. Branch catalog drafts now work for owners and assigned catalog managers. Canonical products are provisioned by catalog operations. Drafts now accept versioned bulk terms and can preview delivered pricing with supplied stock and delivery costs. Offer publication, configured pickup or delivery-zone rules, checkout and post-order flows remain pending. The next increment is configured pickup and delivery-zone pricing.

The Business desk release passed [GitHub CI](https://github.com/SORSIUS/SaudaMart/actions/runs/48005584221) with disposable Supabase, Mailpit and Chromium. The catalog increment passed 38 Python tests, four database tests, web type checking, a production build and browser fixture checks in Chrome and Edge. The catalog browser journey also passed [disposable Supabase CI](https://github.com/SORSIUS/SaudaMart/actions/runs/48006205755). The bulk terms increment passed 39 Python tests, four database tests, type checking and a production build. Its full integration passed in [GitHub CI](https://github.com/SORSIUS/SaudaMart/actions/runs/48007302102).

## Branch stock integration

Branch stock and personal inventory track separate scopes. A balance belongs to a catalog listing at a dispatch location. Stock movements count saleable packs and record the quantity, reason, actor, resulting balance and time. An uncounted item has no balance row. An item with a zero balance has been counted and is out of stock.

Owners and assigned stock clerks can adjust balances. Assigned catalog managers can read stock and use it in estimates. The database locks the business before changing a balance or checking for a repeated adjustment. Estimates convert packs to whole cartons with the saved offer revision and require no inventory write.

The regression suite covers missing balances, invalid input, cross-branch denial, role checks, stale pricing, concurrent deductions, duplicate retries and revocation. The Chromium workflow adds the opening count, tests search and manual quantity, checks a delivered estimate, and records an authorized deduction from a separate staff session. Local checks passed 41 Python tests, five database tests, six shared client tests, workspace type checking, a Vite production build and Android and iOS Expo exports. Chrome and Edge exercised the populated stock and estimate screens with local fixtures and axe at 320, 768 and 1440 CSS pixels.
