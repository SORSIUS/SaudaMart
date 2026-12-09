# SaudaMart

SaudaMart is a planned retail and wholesale marketplace for small shops, suppliers and household customers. Shopkeepers will manage inventory and compare replenishment orders with delivery included. Sellers will publish products and fulfill orders. Customers will shop at retail or qualify for bulk prices.

The [product and launch blueprint](docs/development/SaudaMart-Architecture-and-Proposal.pdf) defines the working release. The marketplace backend starts with verified profiles, business workspaces, branch-scoped roles, staff invitations and capability reviews. The React web app opens on the Business desk. Owners manage branches, teams and trade applications there. Assigned reviewers record decisions. Personal inventory and the savings ledger remain available on web and Expo. Follow implementation changes in the [changelog](CHANGELOG.md).

## Web business desk

Run FastAPI on port 8100 and the Vite web app on port 5173 against the same Supabase project. Apply the numbered migrations through `20261209000500_subscription_status.sql` for team, catalog, stock, and supplier research. Sign in with a confirmed account, then register a business or enter an invitation code. A staff member initially sees only branches granted by the owner. Owners and assigned catalog managers can open **Catalog drafts** for their branch and register an exact product code issued by catalog operations. Draft listings stay private. In **Branch stock**, owners and assigned stock clerks can add or deduct saleable packs. Search by product name or merchant code and open stock activity to see the last ten movements. Assigned catalog managers can see branch balances and activity.

In a draft, open **Bulk terms** to save carton pricing and promotions. A delivered estimate uses the branch's counted packs by default, with a manual carton count available for planning. Delivery charges and budget are entered for each estimate. Estimates do not reserve stock or place orders.

Vite proxies `/v1/marketplace` to FastAPI locally. In production, route that path to FastAPI on the same origin, or set `VITE_MARKETPLACE_API_URL` to its HTTPS origin at build time and add the web origin to FastAPI's `WEB_ORIGINS`. Use the Supabase publishable key in the web build. See [web verification and progress](docs/qa/web-progress.md).

For a production web build, set the Supabase and marketplace API origins before building so the content security policy can authorize those connections. Use a Supabase publishable key or a legacy anon key in either client. See the [security review](docs/qa/security-audit.md) for hosted HTTPS, Auth rate limits and migration checks.

## Supplier research

Owners can import business-private CSV price sheets or structured text PDFs. Purchasers can retrieve exact or semantic product evidence, compare delivered costs, and produce a cited draft for an owner or approver to review. Supabase pgvector and a local BGE model handle retrieval. A bounded Groq tool loop uses the existing Python pricing rules. In **Supplier research → Manage subscription**, a business owner can redeem `Suleiman` for 30 days of Pro without payment. See the [supplier research setup, source templates, and plan limits](docs/qa/supplier-research.md).

## Marketplace backend

From the repository root, start a disposable local Supabase stack. The migration command also applies pending migrations to a running local stack.

```sh
supabase start
supabase migration up --local
supabase status
cd backend
python -m venv .venv
```

Activate the virtual environment before installing or running. On Windows PowerShell, use `. .\.venv\Scripts\Activate.ps1`. Set `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` in the shell that launches FastAPI, using the local CLI output. Marketplace routes work with these two variables. SMTP settings are only needed for the optional signed email hook.

```sh
python -m pip install -r requirements.txt
python -m uvicorn saudamart.main:app --host 127.0.0.1 --port 8100 --reload
```

Sign in with an email-confirmed Supabase user and send the user's access token as `Authorization: Bearer <access_token>`. Open [FastAPI docs on localhost](http://127.0.0.1:8100/docs), use **Authorize**, and try `GET /v1/marketplace/me` to provision the profile. Use `POST /v1/marketplace/businesses` with a client-generated UUID as `creation_key`. Reuse that key when retrying the same creation.

| Workflow | Marketplace API |
| --- | --- |
| Personal profile and visible workspaces | `GET /me` |
| Create a business and a branch | `POST /businesses`, `POST /businesses/{business_id}/locations` |
| Invite or remove staff; grant branch access | Business routes under `/businesses/{business_id}` and `POST /invites/accept` |
| Request and review buy or sell capabilities | `POST /businesses/{business_id}/verifications`, `GET /review/verifications`, `PUT /review/verifications/{case_id}` |

Owners share invitation codes privately. Staff accept using the invited, verified email address and start with assigned-branch scope. An operator grants the private `reviewer` role and assigns a pending case in PostgreSQL. The [marketplace test report](docs/qa/marketplace-backend-test-report.md) gives the operator steps and the verification commands for this milestone.

## Existing foundation

| Area | What you can do |
| --- | --- |
| Savings ledger | Create or join a scheme, invite members with single-use codes, and follow round progress. Owners record contributions and payouts made outside the app. A contribution corrected before payout returns to dues, with the original entry and correction attribution in the history. |
| My Ledger | See your contributions, outstanding amounts and dates, payouts and payment history for the current scheme. |
| Private inventory | Add products with a PKR unit price, optional SKU or barcode number and a restock threshold. Search by name or code, edit product details, adjust stock and filter items that need restocking. |

## Stack

- **Web** — React, TypeScript and Vite
- **Mobile** — React Native, Expo and SecureStore
- **Identity, ledger and inventory** — Supabase Auth, PostgreSQL, row-level security and transactional SQL functions
- **Marketplace API** — FastAPI, HTTPX and Supabase RPCs scoped to the caller
- **Shared client code** — `@supabase/supabase-js`, React hooks and Zod

## Architecture

```mermaid
flowchart LR
    Web["React web client"] --> Supabase["Supabase Auth and Data API"]
    Mobile["Expo mobile client"] --> Supabase
    Supabase --> Postgres["PostgreSQL with RLS"]
    Web --> API["Marketplace FastAPI"]
    API -->|"Caller session"| Supabase
    Supabase -.->|"Signed Send Email Hook"| Mailer["FastAPI SMTP sender"]
    Mailer -.-> SMTP["SMTP provider"]
```

See the [foundation architecture and ERD PDF](docs/architecture/SaudaMart-Foundation-Architecture.pdf) or edit the [ERD source](docs/architecture/erd.dot).

For the marketplace rebuild, review the [ERD reference](docs/architecture/SaudaMart-ERD.pdf), [wired ERD](docs/architecture/SaudaMart-Wired-ERD.pdf), and [DFD and RDBMS diagrams](docs/architecture/SaudaMart-DFD-and-RDBMS.pdf). Edit the [wired ERD source](docs/architecture/SaudaMart-Wired-ERD.drawio) and [DFD and RDBMS source](docs/architecture/SaudaMart-DFD-and-RDBMS.drawio) in Draw.io.

## Quick start on Windows

1. Install **Git, Node.js 24, Python 3.12 and Docker Desktop**. Clone SaudaMart and switch to the release branch containing the supplier and Pro migrations. Run commands from the repository root unless specified.

   ```powershell
   git clone https://github.com/SORSIUS/SaudaMart.git
   Set-Location SaudaMart
   git switch feature/pro-subscriptions
   npm.cmd ci
   py -3.12 -m venv .venv
   .\.venv\Scripts\python.exe -m pip install -r backend/requirements-dev.txt
   npx.cmd --yes supabase@2.122.1 start
   npx.cmd --yes supabase@2.122.1 status
   ```

   Use the actual release branch once merged. The CLI starts Auth, PostgreSQL, pgvector and Mailpit and prints the local endpoints. Keep the status output private.

2. Copy the web and backend `.env.example` files to `.env` in their respective directories. Use the Supabase Project API URL and publishable or anon key in both. Set `GROQ_API_KEY` and a private `RESEARCH_SIGNING_KEY` in the backend for supplier research. Follow [local setup](docs/LOCAL_SETUP.md) for exact settings and key generation.
3. In separate terminals, start FastAPI from `backend` on port 8100 after loading its environment and run `npm.cmd run dev -w @saudamart/web -- --strictPort` from the repository root. Use the [startup commands](docs/RUNNING_THE_PROJECT.md#1-start-services-in-order-windows-powershell). Open `http://localhost:5173` and confirm registration in Mailpit. The API's health check and Swagger run at `http://127.0.0.1:8100/health` and `http://127.0.0.1:8100/docs`.
4. Optional mobile preview. Configure `frontend/mobile/.env` and run `npm.cmd run start -w @saudamart/mobile` from the root. The existing Expo app covers accounts, schemes, ledger and personal inventory. Use the web app for Business desk, supplier research and Pro.

## Setup, release and operations guides

| Task | Guide |
| --- | --- |
| Install tools, configure services and migrate SQL | [Local setup](docs/LOCAL_SETUP.md) |
| Start, stop, build and check the app | [Running the project](docs/RUNNING_THE_PROJECT.md) |
| Test accounts, marketplace, supplier research and Pro | [Manual testing guide](docs/MANUAL_TESTING_GUIDE.md) |
| Deploy to AWS | [AWS deployment](docs/AWS_DEPLOYMENT.md) |
| Host the frontend on Vercel | [Vercel deployment](docs/VERCEL_DEPLOYMENT.md) |
| Host the frontend on Netlify | [Netlify deployment](docs/NETLIFY_DEPLOYMENT.md) |
| Deploy on OCI and compare hosting platforms | [Oracle Cloud deployment](docs/ORACLE_DEPLOYMENT.md) |
| Containerize and build | [Docker guide](docs/DOCKER_GUIDE.md) |
| Build, sign and test Android | [Android build guide](docs/ANDROID_BUILD_GUIDE.md) |
| Build, sign and test iOS | [iOS build guide](docs/IOS_BUILD_GUIDE.md) |
| Configure production Auth, secrets, backups and monitoring | [Production security](docs/PRODUCTION_SECURITY.md) |
| Automate checks, deployment and rollback | [CI/CD guide](docs/CICD_GUIDE.md) |
| Diagnose common failures | [Troubleshooting](docs/TROUBLESHOOTING.md) |

### Send signup and recovery emails in production

1. Run the FastAPI service at a public HTTPS URL with outbound access to your SMTP provider. Set `SUPABASE_URL` to the same project URL the clients use. In that project's Auth URL configuration, set **Site URL** to the deployed web app. Signup links return there after verification, including for accounts created on mobile.
2. Configure `SMTP_HOST`, `SMTP_PORT`, `SMTP_USERNAME`, `SMTP_PASSWORD`, and `SMTP_FROM_EMAIL` on the API host. The sender uses implicit TLS on port 465 and STARTTLS on other ports. Use the provider's SMTP credential and an address authorized to send. For a Gmail project mailbox, create an app password after turning on 2-Step Verification. [Google app password instructions](https://support.google.com/mail/answer/185833)
3. In Supabase **Authentication → Hooks**, create an HTTP **Send Email Hook** pointing to your deployed API's `/v1/auth/email-hook`. Put the generated signing secret in the API host's `SUPABASE_SEND_EMAIL_HOOK_SECRET` and restart the API with all the settings before enabling the hook. Store both secrets in the API host's secret store. For local development, keep them in the ignored backend `.env` and load it when starting FastAPI. [Supabase Send Email Hook](https://supabase.com/docs/guides/auth/auth-hooks/send-email-hook)
4. With email authentication and email confirmation enabled in Supabase, verify a fresh signup and password reset using a test inbox. This hook handles signup and password recovery. Add templates for any other Supabase email flows before enabling those flows.

## Project guide

Use the marketplace blueprint, ERD and DFD above for the rebuild. The previous savings-project guides and test reports describe the historical foundation build through [commit d07f75c](https://github.com/SORSIUS/SaudaMart/tree/d07f75c4e15b64d86b3d3447812c69f5384afcd8).

## Pre-deployment status

Local core verification passed for the supplier workflow, tenant isolation and promotional Pro. Hosted acceptance, database-side draft provenance, Android store signing and iOS device verification remain release gates. See the [requirements and isolation audit](docs/qa/pre-deployment-audit.md).

## Verify changes

See the [release testing report](TESTING_REPORT.md), [bugs and fixes](BUGS_AND_FIXES.md), and [marketplace test report](docs/qa/marketplace-backend-test-report.md) for results and smoke-test instructions.

```sh
npm test
npm run test:db
npm run typecheck
npm run build
npm run export -w @saudamart/mobile
(cd backend && python -m pytest -q tests/python)
```

The database tests run SQL migrations against embedded PostgreSQL with a minimal Supabase Auth fixture. FastAPI tests cover marketplace routes and the signed auth email hook. The native export checks Android and iOS bundling. Device testing requires the Expo toolchain. GitHub Actions runs the automated checks, plus a disposable Supabase and Chromium integration job.

### Check real Supabase sessions

With the local Supabase stack running, set `SAUDAMART_SUPABASE_URL`, `SAUDAMART_SUPABASE_PUBLISHABLE_KEY`, and `SAUDAMART_MAILPIT_URL` using `supabase status`, then run `npm run test:supabase`. The smoke test confirms signup through Mailpit and checks independent SDK sessions. For the marketplace and supplier workflow, seed the disposable catalog as shown in [Checks](.github/workflows/check.yml), activate a Python environment with `backend/requirements.txt` installed, start FastAPI on the loopback interface, and set `SAUDAMART_MARKETPLACE_API_URL` to that local address. Run `npm run test:marketplace:supabase` from the repository root. The supplier check uses native pgvector and the real BGE model, which may download on first run. It supplies deterministic Groq transport responses and uses disposable data.

## Source layout and maintenance

| Directory | Responsibility |
| --- | --- |
| `frontend/web/src` | Browser screens and configuration |
| `frontend/mobile/src` | Native screens and secure storage configuration |
| `packages/core/src` | Auth services, repositories, input validation and shared hooks |
| `backend/saudamart` | FastAPI marketplace and signed auth email routes |
| `backend/tests` | PostgreSQL and FastAPI regression tests |
| `supabase/migrations` | Versioned schema, access policies, ledger operations and stock adjustments |
| `supabase/templates` | Auth email templates |
| `docs/architecture` | [Architecture and relationship diagrams](docs/architecture/SaudaMart-Foundation-Architecture.pdf) |

Keep frontend features in their own folders. Put each reusable function, hook, component and service class in a dedicated file. Keep class methods with the class that owns them. Add database changes in a new dated migration. Validate each feature locally and commit it with its tests before starting another.

See [production migrations](docs/PRODUCTION_SECURITY.md#1-set-up-persistent-services-and-environments) for the hosted Supabase release sequence. Use the same hosted project configuration for the web build, mobile build and FastAPI service.
