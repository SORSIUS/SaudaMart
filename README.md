# Rotating-Savings-Ledger

Rotating-Savings-Ledger is a web and mobile app for tracking rotating savings committees. Members use one account across both apps. The owner creates a scheme, invites members, opens rounds and records contributions and payouts. Owners can copy invitation codes on the web or share them through the mobile share sheet. Owners can revoke all unused invitation codes for a scheme. People who already joined keep their membership. Both apps show round progress and can hide paid-out rounds. Members see their outstanding contributions for each scheme, with amounts and due dates. Scheme members can see who recorded each new contribution or payout and when. Older entries retain their timestamp and show that the recorder is unavailable. Owners can undo a mistaken contribution before payout. The contribution becomes due again, and members can see the correction in the round history. The app records payments made outside the app.

## Stack

- **Web** — React, TypeScript and Vite
- **Mobile** — React Native, Expo and SecureStore
- **Identity and ledger** — Supabase Auth, PostgreSQL, row-level security and transactional SQL functions
- **Assistant API and retrieval** — FastAPI, Groq function calling, BGE text embeddings through FastEmbed, and SQLite vector search through sqlite-vec
- **Shared client code** — `@supabase/supabase-js`, React hooks and Zod

## Architecture

```mermaid
flowchart LR
    Web["React web client"] --> Supabase["Supabase Auth and Data API"]
    Mobile["Expo mobile client"] --> Supabase
    Supabase --> Postgres["PostgreSQL membership policies and ledger RPCs"]
    Web --> API["FastAPI round review"]
    Mobile --> API
    API -->|"Caller token and scheme ID"| Supabase
    API -->|"Function calling and scoped evidence"| Groq["Groq"]
    API -->|"Semantic guide search"| Index["SQLite vector index"]
    Guide["Versioned operating guide"] --> BGE["Local BGE embeddings"] --> Index
```

## Run locally

Use Node.js 24, Python 3.12, Docker and the [Supabase CLI](https://supabase.com/docs/guides/local-development/cli/getting-started).

```sh
npm ci
supabase start
supabase status
```

Copy `frontend/web/.env.example` and `frontend/mobile/.env.example` to `.env` in their respective folders. Set each app's Supabase URL and publishable key using the local CLI output. Both apps must point to the same project. On a physical phone, replace localhost with the development computer's LAN address and use the same reachable network. Android Emulator usually reaches its host through `10.0.2.2`.

```sh
npm run dev -w @rotating-savings-ledger/web
npm run start -w @rotating-savings-ledger/mobile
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
python -m rotating_savings_ledger.index_guide
python -m uvicorn rotating_savings_ledger.main:app --host 0.0.0.0 --port 8100
```

Set `VITE_ASSISTANT_URL` and `EXPO_PUBLIC_ASSISTANT_URL` to the reachable FastAPI base URL. Restart the clients to pick up environment changes. Set `WEB_ORIGINS` to the exact web origin or a comma-separated list of allowed origins.

**Review latest round** runs a read-only workflow. FastAPI authorizes the scheme with the signed-in user's Supabase token. Groq calls `read_ledger_summary` and `review_round`. The latter calculates exact totals and payout readiness, then looks up guide passages. The final model call explains the result. Both clients show the calculated figures and the retrieved source excerpts. Free-form questions use the latest 12 rounds of aggregate data.

The index command embeds the sections in the [savings committee operating guide](backend/knowledge/savings-committee-guide.md) and stores vectors and source excerpts in a local SQLite database. Its first run downloads the public BGE model. Build the index during API setup and rebuild it whenever the guide changes. Keep the index and model cache available to the API process. Read the optional path overrides in [backend/.env.example](backend/.env.example). The guide index contains public operating guidance. Private round data stays in Supabase and is fetched per authorized request. Only the question, aggregate round facts and retrieved passages go to Groq. Before release, configure API gateway rate limits.

### Send signup and recovery emails in production

1. Run the FastAPI service at a public HTTPS URL with outbound access to your SMTP provider. Set `SUPABASE_URL` to the same project URL the clients use. In that project's Auth URL configuration, set **Site URL** to the deployed web app. Signup links return there after verification, including for accounts created on mobile.
2. Configure `SMTP_HOST`, `SMTP_PORT`, `SMTP_USERNAME`, `SMTP_PASSWORD`, and `SMTP_FROM_EMAIL` on the API host. The sender uses implicit TLS on port 465 and STARTTLS on other ports. Use the provider's SMTP credential and an address authorized to send. For a Gmail project mailbox, create an app password after turning on 2-Step Verification. [Google app password instructions](https://support.google.com/mail/answer/185833)
3. In Supabase **Authentication → Hooks**, create an HTTP **Send Email Hook** pointing to your deployed API's `/v1/auth/email-hook`. Put the generated signing secret in the API host's `SUPABASE_SEND_EMAIL_HOOK_SECRET` and restart the API with all the settings before enabling the hook. Store both secrets in the API host's secret store. For local development, keep them in the ignored backend `.env` and load it when starting FastAPI. [Supabase Send Email Hook](https://supabase.com/docs/guides/auth/auth-hooks/send-email-hook)
4. With email authentication and email confirmation enabled in Supabase, verify a fresh signup and password reset using a test inbox. This hook handles signup and password recovery. Add templates for any other Supabase email flows before enabling those flows.

## Project guide

Start with the [workflow PDF](docs/development/Rotating-Savings-Ledger-Workflow.pdf) for the committee workflow and the SaaS, Agentic AI, and RAG implementation. See the [Software Requirements Specification](docs/development/software-requirements.md) for acceptance checks and course brief coverage. The [editable project guide](docs/development/project-guide.md) explains the code paths. The [printable project guide](docs/development/Rotating-Savings-Ledger-Project-Guide.pdf) documents the ledger baseline.

## Verify changes

See the [functional and non-functional test report](docs/qa/test-report.md) for coverage and browser test instructions.

```sh
npm test
npm run test:db
npm run typecheck
npm run build
npm run export -w @rotating-savings-ledger/mobile
(cd backend && python -m pytest -q tests/python)
```

The database tests run SQL migrations against embedded PostgreSQL with a minimal Supabase Auth fixture. FastAPI tests use service fixtures and exercise a persisted vector index. The native export checks Android and iOS bundling. Device testing requires the Expo toolchain. GitHub Actions runs the automated checks, plus a disposable Supabase and Chromium integration job.

### Check real Supabase sessions

With the local Supabase stack running, set `RSL_SUPABASE_URL`, `RSL_SUPABASE_PUBLISHABLE_KEY`, and `RSL_MAILPIT_URL` using `supabase status`, then run `npm run test:supabase`. The smoke test confirms a signup through Mailpit and uses two independent SDK sessions to verify that both clients can see the same ledger, including a recorded contribution, its correction, and the final payout. It creates disposable data in the local database.

## Source layout and maintenance

| Directory | Responsibility |
| --- | --- |
| `frontend/web/src` | Browser screens and configuration |
| `frontend/mobile/src` | Native screens and secure storage configuration |
| `packages/core/src` | Auth services, repositories, input validation and shared hooks |
| `backend/rotating_savings_ledger` | FastAPI routes, assistant orchestration and external service clients |
| `backend/knowledge` | Public operating guide used as the retrieval corpus |
| `backend/tests` | PostgreSQL and FastAPI regression tests |
| `supabase/migrations` | Versioned schema, access policies and ledger operations |
| `supabase/templates` | Auth email templates |
| `docs/architecture` | [Architecture and relationship diagrams](docs/architecture/Rotating-Savings-Ledger-Architecture.pdf) |

Keep frontend features in their own folders. Put each reusable function, hook, component and service class in a dedicated file. Keep class methods with the class that owns them. Add database changes in a new dated migration. Validate each feature locally and commit it with its tests before starting another.

Money is tracked in PKR with database decimal values. A round snapshots its participants when it opens. Each round member can have one fixed contribution. Owners can record one payout after all contributions are recorded. Membership controls visibility across both apps.

For hosted Supabase, link the intended project and apply migrations with `supabase db push`. Use the same hosted project configuration for the web build, mobile build and FastAPI service.
