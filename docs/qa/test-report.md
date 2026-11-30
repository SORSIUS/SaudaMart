# Rotating-Savings-Ledger test report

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

The browser smoke defaults to web port 5173 and Mailpit port 54324. Use `RSL_WEB_URL` and `RSL_MAILPIT_URL` to override them. Set `RSL_AXE_SCRIPT` to the path of an installed axe-core script to run the automated accessibility assertions. Set `RSL_CHROMIUM` to use a system Chromium binary. The test creates disposable accounts and ledger entries.

## Dashboard redesign verification

The Chromium workflow passed with real local Supabase services and the production web build. It verified that a newly created scheme is selected, then exercised invitations, outstanding dues, corrections, payouts and password recovery. Axe found no violations in the tested desktop and 390-pixel ledger views after the scheme button’s accessible name was aligned with its visible text. Android and iOS bundles exported successfully. The four FastAPI tests include malformed provider messages and upstream rate limits. Native runtime and live Groq still require separate verification.

For a built frontend, set `RSL_WEB_DIST` to the Vite output folder and `RSL_SUPABASE_URL` to the local URL used in the build. The browser test then serves those files within Chromium and forwards requests to the local API.
