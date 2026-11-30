# Rotating-Savings-Ledger

Rotating-Savings-Ledger is a web and mobile app for tracking rotating savings committees. Members use one account across both apps. The owner creates a scheme, invites members, opens rounds and records contributions and payouts. Owners can copy invitation codes on the web or share them through the mobile share sheet. Owners can revoke all unused invitation codes for a scheme. People who already joined keep their membership. Both apps show round progress and can hide paid-out rounds. Members see their outstanding contributions for each scheme, with amounts and due dates. Scheme members can see who recorded each new contribution or payout and when. Older entries retain their timestamp and show that the recorder is unavailable. Owners can undo a mistaken contribution before payout. The contribution becomes due again, and members can see the correction in the round history. The app records payments made outside the app.

## Stack

- **Web** — React, TypeScript and Vite
- **Mobile** — React Native, Expo and SecureStore
- **Identity and ledger** — Supabase Auth, PostgreSQL, row-level security and transactional SQL functions
- **Assistant API** — Python, FastAPI and HTTPX with Groq's `openai/gpt-oss-120b`
- **Shared client code** — `@supabase/supabase-js`, React hooks and Zod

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

Verify development emails in the Mailpit inbox listed by `supabase status`. In hosted Supabase, set the Auth Site URL to the deployed web app and configure SMTP for verification and recovery. In the hosted **Reset Password** email template, use the contents of [recovery.html](supabase/templates/recovery.html) so both apps can accept an email code.

### Start the assistant

The ledger works with the assistant disabled. To enable it, configure the FastAPI process from `backend/.env.example`. Use the Supabase publishable key for that same project and store one Groq key in the API host's secret store. For local testing, set those variables in the shell that launches FastAPI. The `.env.example` file documents the variables and is never loaded automatically.

```sh
cd backend
python -m venv .venv
. .venv/bin/activate
python -m pip install -r requirements-dev.txt
python -m uvicorn rotating_savings_ledger.main:app --host 0.0.0.0 --port 8100
```

Set `VITE_ASSISTANT_URL` and `EXPO_PUBLIC_ASSISTANT_URL` to the reachable FastAPI base URL. Restart the clients to pick up environment changes. Set `WEB_ORIGINS` to the exact web origin or a comma-separated list of allowed origins.

The assistant sends the user's question and up to 12 recent rounds of aggregate ledger data to Groq. The tool result contains contribution amounts, due dates, counts and payout amounts. FastAPI forwards the user's Supabase token to enforce database access and gives Groq a read-only tool. Each question uses at most two model calls. Configure rate limits at the API gateway before making the endpoint broadly available.

## Project guide

Read the [PDF project guide](docs/development/Rotating-Savings-Ledger-Project-Guide.pdf) or its [editable source](docs/development/project-guide.md) for the file reference, code paths, and a guided test session.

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

The database tests run SQL migrations against embedded PostgreSQL with a minimal Supabase Auth fixture. The FastAPI tests mock Supabase and Groq HTTP responses. The native export checks Android and iOS bundling. Running an Android or iOS build on a device requires the regular Expo toolchain. GitHub Actions runs the suites and builds on pushes and pull requests.

### Check real Supabase sessions

With the local Supabase stack running, set `RSL_SUPABASE_URL`, `RSL_SUPABASE_PUBLISHABLE_KEY`, and `RSL_MAILPIT_URL` using `supabase status`, then run `npm run test:supabase`. The smoke test confirms a signup through Mailpit and uses two independent SDK sessions to verify that both clients can see the same ledger, including a recorded contribution, its correction, and the final payout. It creates disposable data in the local database.

## Source layout and maintenance

| Directory | Responsibility |
| --- | --- |
| `frontend/web/src` | Browser screens and configuration |
| `frontend/mobile/src` | Native screens and secure storage configuration |
| `packages/core/src` | Auth services, repositories, input validation and shared hooks |
| `backend/rotating_savings_ledger` | FastAPI routes, assistant orchestration and external service clients |
| `backend/tests` | PostgreSQL and FastAPI regression tests |
| `supabase/migrations` | Versioned schema, access policies and ledger operations |
| `supabase/templates` | Auth email templates |
| `docs/architecture` | [Architecture and relationship diagrams](docs/architecture/Rotating-Savings-Ledger-Architecture.pdf) |

Keep frontend features in their own folders. Put each reusable function, hook, component and service class in a dedicated file. Keep class methods with the class that owns them. Add database changes in a new dated migration. Validate each feature locally and commit it with its tests before starting another.

Money is tracked in PKR with database decimal values. A round snapshots its participants when it opens. Each round member can have one fixed contribution. Owners can record one payout after all contributions are recorded. Membership controls visibility across both apps.

For hosted Supabase, link the intended project and apply migrations with `supabase db push`. Use the same hosted project configuration for the web build, mobile build and FastAPI service.
