# Changelog

## 2026-12-09

- Added a release compliance matrix and direct two-account checks for profiles, stock, RAG evidence, citations and concurrent sheet quota enforcement.
- Serialized supplier sheet mutations with workspace approvals and plan changes. Return a scoped 404 for an unavailable sheet ID. Added browser coverage for account switching after sign-out.
- Reverified Windows setup with Python 3.12 and disposable Supabase, including live Groq and production container checks. Updated the browser test to select the stock movement control by its accessible role.
- Added 13 guides covering Windows setup, application startup, manual testing, AWS/Vercel/Netlify/OCI hosting, Docker, Android and iOS releases, production security, CI/CD and troubleshooting.
- Updated the README with a full-stack quick start, documentation links and the native app scope. Container, deployment workflow and EAS configuration examples are documented as optional additions.

- Added server-timed refresh for the Pro countdown and expiry in an open supplier workspace. Show scheduled cancellation in plan administration and validate subscription mutation responses at the API boundary.
- Tightened supplier semantic relevance after a real BGE tea query returned unrelated rice. The new migration preserves confirmed product-code lookup and tenant and plan restrictions.
- Bounded supplier document parsing with the existing research concurrency limit. Completed valid agent runs when model replies omit token totals or return null usage metadata.
- Added QA checks for rejected documents, unavailable tools, provider throttling and a disposable native Supabase supplier workflow covering real embeddings, cited drafts, re-indexing, and Pro ranking after cancellation.
- Added release testing, performance, security, and bug records with local and hosted verification tracked separately.

- Added owner redemption of the configurable `Suleiman` promotion for 30 days of workspace Pro, with server-side validation, one redemption per owner and workspace, and attempt limits.
- Added subscription start and expiry dates, remaining days, activation source, history, and cancellation that preserves active Pro until expiry.
- Added Pro-only cost-per-pack ranking with database-backed entitlement checks. Free quotas resume automatically after expiry without resetting usage. Supplier search uses the active plan's sheet allowance and retains excess sheets.
- Added subscription migration, API and browser coverage for invalid, concurrent, repeated and unauthorized redemption, expiry, and cancellation.

- Added a private supplier research workspace with CSV and structured text PDF indexing, local BGE embeddings, Supabase vector retrieval, and source revision tracking.
- Added a bounded Groq agent that retrieves shop-specific evidence, checks exact product codes, compares delivered prices with the existing pricing engine, and prepares a cited draft.
- Added human draft approval, signed draft verification, Free and time-limited Pro entitlements, monthly usage reservations, and a research activity history.
- Added an operator-only plan dashboard with workspace search, usage totals, and audited Pro activation or cancellation.
- Pinned the PDF parser to the patched pypdf release identified by the dependency audit.
- Added import templates, database and agent regressions, and setup instructions for provider secrets and migrations.

## 2026-12-08

### Security

- Added a 32 KiB marketplace request limit and generic validation responses so large bodies are rejected before parsing and submitted values stay out of API errors.
- Added privacy and security headers for marketplace and Auth API responses. Restricted the production web content policy to bundled assets and configured API origins.
- Added web and Expo configuration guards for publishable or legacy anonymous Supabase keys. Invalid settings stop the build without printing the configured value.
- Added a Supabase migration that checks current marketplace account bans and deletions when authorizing protected database operations. Aligned the local Auth minimum password length with both clients.
- Added regressions for streamed and declared request size, CORS, validation redaction, public client configuration, and restricted Auth accounts.

- Removed the sign-in photograph request on narrow screens and improved keyboard scroll clearance under desktop navigation.
- Redesigned web sign-in and connected the Business desk to FastAPI for business registration, team invitations, named branch grants, staff removal and trade verification.
- Added an owner-only team directory and a reviewer flag scoped to the signed-in account. The roster never returns invitation codes.
- Added private branch catalog drafts tied to canonical products. Owners and assigned catalog managers can create and review drafts in the Business desk.
- Added revisioned bulk terms, duplicate-safe saves and a delivered estimate from the saved terms in each branch catalog draft.
- Added delivered quote arithmetic for whole cartons, repeatable promotions, order minimums, stock, delivery and budgets.
- Added browser coverage for distinct owner and employee sessions, access revocation and personal stock movements.
- Added searchable branch stock balances and recent movement history. Owners and assigned stock clerks can record pack-level receipts and deductions with a reason.
- Made stock adjustments atomic and replay-safe. Concurrent deductions cannot take a balance below zero, and branch access is checked again before writing.
- Added branch-backed bulk estimates alongside manual carton scenarios. Estimates reject stale bulk revisions and show which stock source was used.
- Moved Supabase RPC transport out of the route module and reused its connection pool across requests while keeping authorization headers scoped to each caller.
- Extended database, API and browser coverage for branch isolation, concurrent adjustments, retry safety, invalid inputs and stock-backed estimates.

## 2026-12-04

- Return HTTP 502 when Supabase sends a response that fails the marketplace API contract.
- Prevent caching of marketplace account and verification reads.
- Reran the backend, client and build checks. Recorded the remaining Expo dependency advisories in the marketplace test report.

## 2026-12-03

### Retire the savings-project backend

- Removed the savings-round assistant, its HTTP route, Groq client, guide corpus, local vector-index code and their runtime dependencies.
- Removed assistant-only client code and UI entries. The existing signup, recovery, ledger and inventory screens still use their Supabase repositories.
- Kept the marketplace API, PostgreSQL migrations and signed Auth email hook. Streamlined backend tests around marketplace access and shared authentication.
- Linked the historical foundation guides to their original Git snapshot.

### Marketplace backend milestone 1

- Added a backend implementation sheet to the DFD/RDBMS PDF and Draw.io workbook.
- Added Marketplace PostgreSQL migrations for verified profiles, businesses, memberships, roles, branch grants, invitations, capability reviews and audit events.
- Kept marketplace data in its own schema. Public RPCs use the caller's verified Supabase identity, while row-level security limits direct reads.
- Added FastAPI routes under /v1/marketplace for workspace onboarding, invitations, branch access and verification review. Added OpenAPI response schemas and enabled the required browser request methods.
- Made business creation safe to retry with a client creation key. Serialized access changes per workspace and stored invitation digests in place of raw codes.
- Added database and API tests, plus a disposable Supabase integration test in CI. Updated the README and wrote a dedicated marketplace test report.
- Kept runtime packages pinned in backend/requirements.txt and documented which features use them. The identity routes run over HTTP without a FastMCP service.

### Earlier design baseline

- Defined the working launch, marketplace roles and quote-to-receipt workflow in the architecture proposal.
- Documented table keys, relationships and ownership in the ERD and wired ERD.
- Created balanced DFD Levels 0, 1 and 2 and relational diagrams. Versioned the PDFs and their editable sources alongside the foundation references.
