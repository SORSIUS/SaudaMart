# SaudaMart

SaudaMart is a planned retail and wholesale marketplace for small shops, suppliers and household customers. Shopkeepers will manage inventory and compare replenishment orders with delivery included. Sellers will publish products and fulfill orders. Customers will shop at retail or qualify for bulk prices.

The [product and launch blueprint](docs/development/SaudaMart-Architecture-and-Proposal.pdf) defines the working release. The marketplace backend starts with verified profiles, business workspaces, branch-scoped roles, staff invitations and capability reviews. The existing web and Expo apps use the reusable accounts, stock and ledger foundation. Follow implementation changes in the [changelog](CHANGELOG.md).

## Marketplace backend

From the repository root, start a disposable local Supabase stack. The migration command also applies pending migrations to a running local stack.

```sh
supabase start
supabase migration up --local
supabase status
cd backend
python -m venv .venv
```

Activate the virtual environment before installing or running. On Windows PowerShell, use `. .\.venv\Scripts\Activate.ps1`. Set `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` in the shell that launches FastAPI, using the local CLI output. Marketplace routes work with these two variables. The guide index, Groq and SMTP settings support the separate foundation features below.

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
| Ledger assistant | Review a round using authorized ledger totals, exact PKR calculations and excerpts retrieved from the operating guide. |

## Stack

- **Web** — React, TypeScript and Vite
- **Mobile** — React Native, Expo and SecureStore
- **Identity, ledger and inventory** — Supabase Auth, PostgreSQL, row-level security and transactional SQL functions
- **Assistant API and retrieval** — FastAPI, Groq function calling, BGE text embeddings through FastEmbed, and SQLite vector search through sqlite-vec
- **Shared client code** — `@supabase/supabase-js`, React hooks and Zod

## Architecture

```mermaid
flowchart LR
    Web["React web client"] --> Supabase["Supabase Auth and Data API"]
    Mobile["Expo mobile client"] --> Supabase
    Supabase --> Postgres["PostgreSQL ledger and inventory with RLS"]
    Web --> API["FastAPI round review"]
    Mobile --> API
    API -->|"Caller token and scheme ID"| Supabase
    API -->|"Function calling and scoped evidence"| Groq["Groq"]
    API -->|"Semantic guide search"| Index["Server-side SQLite + sqlite-vec"]
    Guide["Versioned operating guide"] --> BGE["Local BGE embeddings"] --> Index
    Supabase -.->|"Signed Send Email Hook"| Mailer["FastAPI SMTP sender"]
    Mailer -.-> SMTP["SMTP provider"]
```

See the [foundation architecture and ERD PDF](docs/architecture/SaudaMart-Foundation-Architecture.pdf) or edit the [ERD source](docs/architecture/erd.dot).

For the marketplace rebuild, review the [ERD reference](docs/architecture/SaudaMart-ERD.pdf), [wired ERD](docs/architecture/SaudaMart-Wired-ERD.pdf), and [DFD and RDBMS diagrams](docs/architecture/SaudaMart-DFD-and-RDBMS.pdf). Edit the [wired ERD source](docs/architecture/SaudaMart-Wired-ERD.drawio) and [DFD and RDBMS source](docs/architecture/SaudaMart-DFD-and-RDBMS.drawio) in Draw.io.

## Run locally

Use Node.js 24, Python 3.12, Docker and the [Supabase CLI](https://supabase.com/docs/guides/local-development/cli/getting-started).

```sh
npm ci
supabase start
supabase status
```

Copy `frontend/web/.env.example` and `frontend/mobile/.env.example` to `.env` in their respective folders. Set each app's Supabase URL and publishable key using the local CLI output. Both apps must point to the same project. On a physical phone, replace localhost with the development computer's LAN address and use the same reachable network. Android Emulator usually reaches its host through `10.0.2.2`.

```sh
npm run dev -w @saudamart/web
npm run start -w @saudamart/mobile
```

To preview the React Native ledger while the services are unavailable, start Expo with the mobile Supabase values unset. The development app shows sample dues, round progress, and a paid-round filter. The preview is read-only and uses local sample data. Production builds require configuration to show a ledger.

Open **Inventory** after signing in to manage your own stock. Add a product with a unit, opening stock, low-stock threshold, PKR unit price, and optional product code. Use **Adjust stock** to record quantities in or out and **Edit product** to update the price, code, or product details. Inventory is private to each account and uses the numbered Supabase migrations.

Verify development emails in the Mailpit inbox listed by `supabase status`. The local [Reset Password template](supabase/templates/recovery.html) sends the code both apps accept. For hosted account emails through FastAPI, follow the setup below.

### Start the assistant

The ledger works with the assistant disabled. To enable it, configure the FastAPI process from `backend/.env.example`. Use the Supabase publishable key for that same project and store one Groq key in the API host's secret store. For local testing, set those variables in the shell that launches FastAPI. The `.env.example` file documents the variables and is never loaded automatically.

```sh
cd backend
python -m venv .venv
. .venv/bin/activate
python -m pip install -r requirements-dev.txt
python -m saudamart.index_guide
python -m uvicorn saudamart.main:app --host 0.0.0.0 --port 8100
```

In Windows PowerShell, activate the environment with `. .\.venv\Scripts\Activate.ps1`, or run the same commands using `.\.venv\Scripts\python.exe`.

Set `VITE_ASSISTANT_URL` and `EXPO_PUBLIC_ASSISTANT_URL` to the reachable FastAPI base URL. Restart the clients to pick up environment changes. Set `WEB_ORIGINS` to the exact web origin or a comma-separated list of allowed origins.

**Review latest round** runs a read-only workflow. FastAPI authorizes the scheme with the signed-in user's Supabase token. Groq calls `read_ledger_summary` and `review_round`. The latter calculates exact totals and payout readiness, then looks up guide passages. The final model call explains the result. Both clients show the calculated figures and the retrieved source excerpts. Free-form questions use the latest 12 rounds of aggregate data.

### RAG storage and packaging

| Data | Where it lives |
| --- | --- |
| Accounts, schemes, rounds, payments, payouts and inventory | Supabase Auth and PostgreSQL. Scheme membership policies protect the shared ledger. Each inventory item belongs to one account. |
| Guide text and embeddings | The FastAPI host builds `backend/.ledger-data/guide.sqlite` from the versioned [operating guide](backend/knowledge/savings-committee-guide.md). FastEmbed uses `BAAI/bge-small-en-v1.5`. SQLite stores the embeddings and sqlite-vec computes cosine distances for retrieval. |

Deploy FastAPI with the Python dependencies in `backend/requirements.txt`. Run `python -m saudamart.index_guide` from `backend` at deploy time and whenever the guide changes. The first build downloads the model. Keep the built index and model cache with the API image or on persistent storage. Set `LEDGER_GUIDE_INDEX` and `LEDGER_MODEL_CACHE` to absolute paths if needed. The web bundle and Expo builds use the FastAPI HTTPS URL. They need neither ChromaDB nor local copies of the embedding model or vector index.

For the current public guide, keep the tested SQLite and sqlite-vec setup. An in-app document uploader would be a separate feature. For shared uploads, use private Supabase Storage for original files and Postgres with pgvector for chunks, embeddings and source metadata. Run extraction and embedding on the server, and apply matching account or scheme access policies to both files and retrieved chunks. [Supabase vector search](https://supabase.com/docs/guides/ai/semantic-search) · [Storage access controls](https://supabase.com/docs/guides/storage/security/access-control)

FastAPI retrieves the selected scheme's aggregate data on demand using the caller's Supabase token. Groq receives the question, scoped aggregate facts and retrieved guide excerpts. Private inventory stays outside the assistant's review scope. Configure API gateway rate limits before release.

### Send signup and recovery emails in production

1. Run the FastAPI service at a public HTTPS URL with outbound access to your SMTP provider. Set `SUPABASE_URL` to the same project URL the clients use. In that project's Auth URL configuration, set **Site URL** to the deployed web app. Signup links return there after verification, including for accounts created on mobile.
2. Configure `SMTP_HOST`, `SMTP_PORT`, `SMTP_USERNAME`, `SMTP_PASSWORD`, and `SMTP_FROM_EMAIL` on the API host. The sender uses implicit TLS on port 465 and STARTTLS on other ports. Use the provider's SMTP credential and an address authorized to send. For a Gmail project mailbox, create an app password after turning on 2-Step Verification. [Google app password instructions](https://support.google.com/mail/answer/185833)
3. In Supabase **Authentication → Hooks**, create an HTTP **Send Email Hook** pointing to your deployed API's `/v1/auth/email-hook`. Put the generated signing secret in the API host's `SUPABASE_SEND_EMAIL_HOOK_SECRET` and restart the API with all the settings before enabling the hook. Store both secrets in the API host's secret store. For local development, keep them in the ignored backend `.env` and load it when starting FastAPI. [Supabase Send Email Hook](https://supabase.com/docs/guides/auth/auth-hooks/send-email-hook)
4. With email authentication and email confirmation enabled in Supabase, verify a fresh signup and password reset using a test inbox. This hook handles signup and password recovery. Add templates for any other Supabase email flows before enabling those flows.

## Project guide

See the [foundation workflow PDF](docs/development/SaudaMart-Foundation-Workflow.pdf) for the implemented committee and assistant flows. The [foundation requirements](docs/development/software-requirements.md) and [editable project guide](docs/development/project-guide.md) describe the current code and its tests. The [printable foundation guide](docs/development/SaudaMart-Foundation-Project-Guide.pdf) is also available.

## Verify changes

See the [functional and non-functional test report](docs/qa/test-report.md) for coverage and browser test instructions.

```sh
npm test
npm run test:db
npm run typecheck
npm run build
npm run export -w @saudamart/mobile
(cd backend && python -m pytest -q tests/python)
```

The database tests run SQL migrations against embedded PostgreSQL with a minimal Supabase Auth fixture. FastAPI tests use service fixtures and exercise a persisted vector index. The native export checks Android and iOS bundling. Device testing requires the Expo toolchain. GitHub Actions runs the automated checks, plus a disposable Supabase and Chromium integration job.

### Check real Supabase sessions

With the local Supabase stack running, set `SAUDAMART_SUPABASE_URL`, `SAUDAMART_SUPABASE_PUBLISHABLE_KEY`, and `SAUDAMART_MAILPIT_URL` using `supabase status`, then run `npm run test:supabase`. The smoke test confirms a signup through Mailpit and uses two independent SDK sessions to verify that both clients can see the same ledger, including a recorded contribution, its correction, and the final payout. It creates disposable data in the local database.

## Source layout and maintenance

| Directory | Responsibility |
| --- | --- |
| `frontend/web/src` | Browser screens and configuration |
| `frontend/mobile/src` | Native screens and secure storage configuration |
| `packages/core/src` | Auth services, repositories, input validation and shared hooks |
| `backend/saudamart` | FastAPI routes, assistant orchestration and external service clients |
| `backend/knowledge` | Public operating guide used as the retrieval corpus |
| `backend/tests` | PostgreSQL and FastAPI regression tests |
| `supabase/migrations` | Versioned schema, access policies, ledger operations and stock adjustments |
| `supabase/templates` | Auth email templates |
| `docs/architecture` | [Architecture and relationship diagrams](docs/architecture/SaudaMart-Foundation-Architecture.pdf) |

Keep frontend features in their own folders. Put each reusable function, hook, component and service class in a dedicated file. Keep class methods with the class that owns them. Add database changes in a new dated migration. Validate each feature locally and commit it with its tests before starting another.

Money is tracked in PKR with database decimal values. A round snapshots its participants when it opens. Each round member can have one fixed contribution. Owners can record one payout after all contributions are recorded. Membership controls visibility across both apps.

For hosted Supabase, link the intended project and apply migrations with `supabase db push`. Use the same hosted project configuration for the web build, mobile build and FastAPI service.
