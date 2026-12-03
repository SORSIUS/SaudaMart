# SaudaMart test report

> Historical savings-project reference. The paths and commands below refer to [commit d07f75c](https://github.com/SORSIUS/SaudaMart/tree/d07f75c4e15b64d86b3d3447812c69f5384afcd8). For the current backend, use the [marketplace test report](marketplace-backend-test-report.md).

Tested November 30, 2026 using live local PostgreSQL 17, Supabase Auth, PostgREST and Mailpit, plus Chromium and the repository's automated suites. The live stack used separate containers so it could run within the workspace's Docker storage limit.

## Functional requirements

| Feature | Verification | Result |
| --- | --- | --- |
| Account registration, verification, sign-in and sign-out | Registered through the web UI, verified through Mailpit, signed in from separate contexts, and signed out | Passed |
| Shared account and ledger access | Signed in twice through independent real Supabase SDK sessions and confirmed both can read the same scheme and recorded actions | Passed at the service boundary |
| Password recovery | Requested an email code, set a new password, signed in, and confirmed membership persisted | Passed in Chromium |
| Create and list schemes | Created a scheme through the UI and checked atomic creation and membership isolation in PostgreSQL | Passed |
| Invitations | Generated and copied a code, joined as another user, revoked unused invites, and tested single use, authorization and scheme scoping in SQL | Passed |
| Open a round and record contributions | Opened a round, recorded both contributions, and verified the participant snapshot and owner restriction | Passed |
| Correct a contribution and see its audit history | Undid a contribution, saw it become due again, re-recorded it, and checked the audit trail. SQL tests also covered stale retries and post-payout rejection | Passed |
| Record a payout | Confirmed a fully funded payout in the UI and checked the recipient and exact amount. SQL tests rejected an underfunded payout | Passed |
| Outstanding contributions and status filter | Verified due date and amount, filtered out paid rounds, and tested eligibility and due-date ordering | Passed |
| Refresh on return | Triggered web focus in a separate member session and observed newly opened round data | Passed in Chromium |
| Ledger assistant | Checked the FastAPI health route, authentication, scoped read-only tool calls, and denial before provider access with mocked HTTP | Passed with mocks |
| Mobile-specific features | Exported Android and iOS bundles. Native sharing, SecureStore, and foreground behavior require a device or emulator run | Bundle checks passed. Native runtime unverified |

## Non-functional requirements

| Category | Check | Result |
| --- | --- | --- |
| Authorization and privacy | SQL role tests for unrelated scheme access, owner-only writes, and read-only agent summaries. Live browser verified scheme isolation before joining | Passed for covered cases |
| Data integrity and reliability | SQL and live SDK checks for duplicate contributions, concurrent writes, audit preservation, and totals after correction | Passed for covered cases |
| Accessibility | axe scan of the open ledger in desktop and narrow Chromium viewports. Keyboard focus checked on the sign-in form | No automated violations in the scanned views. Screen-reader behavior and full WCAG conformance unverified |
| Responsive layout | Open ledger exercised at 390 pixels with a horizontal-overflow assertion | Passed at the tested size |
| Build and type safety | TypeScript workspace checks, production web build, Expo Android and iOS exports | Passed |
| Dependency hygiene | `npm audit --omit=dev` reported 11 advisories across the dependency tree, 9 moderate and 2 high. npm flags the high severity entries as `@expo/cli` and its transitive `zod` | Findings open |
| Performance and scalability | Production web build produced approximately 84 KB gzip JavaScript. Load, latency, and production uptime under real traffic were outside the local test | Bundle size measured. Production performance unverified |

The browser test found that the locale's default PKR formatter discarded fractional amounts. The formatter now shows two decimal places, and the regression checks both contributions and payouts.

Live Groq was not exercised because the test environment had no configured Groq credentials. The browser suite runs the web app in Chromium. Native mobile verification needs an Android emulator, iOS simulator, or device.

## Reproduce

Run the commands under **Verify changes** in the [README](../../README.md). For the browser workflow, start a disposable local Supabase stack and the configured web dev server. Install Playwright in a test virtual environment.

```sh
python -m pip install playwright
python -m playwright install chromium
python backend/tests/browser/web_smoke.py
```

The browser smoke defaults to web port 5173 and Mailpit port 54324. Use `SAUDAMART_WEB_URL` and `SAUDAMART_MAILPIT_URL` to override them. Set `SAUDAMART_AXE_SCRIPT` to the path of an installed axe-core script to run the automated accessibility assertions. Set `SAUDAMART_CHROMIUM` to use a system Chromium binary. The test creates disposable accounts and ledger entries.

## Dashboard redesign verification

The Chromium workflow passed with real local Supabase services and the production web build. It verified that a newly created scheme is selected, then exercised invitations, outstanding dues, corrections, payouts and password recovery. Axe found no violations in the tested desktop and 390-pixel ledger views after the scheme button’s accessible name was aligned with its visible text. Android and iOS bundles exported successfully. The four FastAPI tests include malformed provider messages and upstream rate limits. Native runtime and live Groq still require separate verification.

For a built frontend, set `SAUDAMART_WEB_DIST` to the Vite output folder and `SAUDAMART_SUPABASE_URL` to the local URL used in the build. The browser test then serves those files within Chromium and forwards requests to the local API.

## Round review and workspace update

| Check | Current Windows evidence |
| --- | --- |
| Shared account input, dues, amounts and round state | 5 TypeScript tests passed |
| Scheme isolation, owner-only mutations, invitations, payouts and correction retries | 6 embedded PostgreSQL tests passed |
| Assistant authorization, decimal calculations, invalid tool inputs, upstream errors and vector persistence | 15 Python tests passed |
| Semantic search | Indexed 6 guide sections with the public BGE model and verified matching passages for empty, collecting, ready and paid rounds, plus a correction query |
| Web sign-in, scheme selection, round progress, token forwarding and review citations | Production build passed in Chromium at 1280px and 390px using real FastAPI and local vector search with Supabase and Groq service fixtures. No horizontal overflow or axe violations in the checked views |
| Expo mobile UI | TypeScript passed and both Android and iOS bundles exported. Device behavior is pending |

The disposable Supabase GitHub Actions job runs the live two-session SDK test and the Chromium account, invitation and ledger workflow.

## Hosted verification on 2 December 2026

Supabase recorded inventory migration `20261202000100` on the linked project. The production web build was served locally in Chromium and used hosted Supabase with two disposable, pre-confirmed accounts. The test accounts and generated data were removed afterward.

| Check | Result |
| --- | --- |
| Inventory on desktop and at 390px | Added a product priced at PKR 450.25 with code `001-TEA`, found it by code, edited the price to PKR 455.50, and recorded stock out and in. Verified the low-stock indicator, rejected an overdraw, checked persistence after reload, and verified that each account saw its own products. |
| Savings ledger | Signed in through both accounts. Verified display-name defaults, scheme creation, invitations and revocation, contribution dues, a correction, payout, My Ledger history, and the paid-round filter. |
| Live assistant | The first browser request returned HTTP 502. A follow-up browser run returned HTTP 200, displayed the paid-round review, and showed sources retrieved from the operating guide. |
| Automated checks | All 6 shared tests, 7 database tests, and 23 Python tests passed. TypeScript, the web build, and the Android and iOS bundle exports passed. |
| Release checks | The signed email hook and SMTP path passed with test fixtures. Live signup and recovery email delivery, public HTTPS deployment, and native device runtime remain pending. |

### Interface refresh verification

The updated browser contract passed at 1280px and 390px with axe enabled. It verified inventory search and the restock filter, the selected scheme after switching workspaces, and the displayed assistant citations. The production web build passed a separate run against hosted Supabase and live Groq. That run covered inventory editing and adjustments, account isolation, the savings ledger, and a cited round review. The disposable accounts and test records were removed.

### Reproduce the Windows browser contract

Install Playwright and Chromium or set `SAUDAMART_CHROMIUM` to a local Chrome executable. Build the guide index before running the test. From the repo root, build the frontend with test-only origins:

```powershell
$env:VITE_SUPABASE_URL = 'http://127.0.0.1:55431'
$env:VITE_SUPABASE_PUBLISHABLE_KEY = 'fixture-key'
$env:VITE_ASSISTANT_URL = 'http://127.0.0.1:55111'
$dist = Join-Path $PWD 'backend/.ledger-data/browser-dist'
npm run build -w @saudamart/web -- --outDir $dist --emptyOutDir
Set-Location backend
$env:PYTHONPATH = $PWD.Path
$env:SAUDAMART_BROWSER_DIST = $dist
python tests/browser/workspace_contract.py
```

Set `SAUDAMART_AXE_SCRIPT` to an installed axe-core script to include the accessibility scan. The contract test intercepts the test-only origins and creates no external accounts or records.
