# Install SaudaMart on Windows

## What you are installing

| Location | Purpose |
| --- | --- |
| `frontend/web` | React 19 and TypeScript UI, Vite dev server and static production build. Includes Business desk. |
| `frontend/mobile` | Expo SDK 55 and React Native 0.83 Android/iOS client for account, schemes, ledger and private inventory. |
| `packages/core` | Shared Supabase repositories, hooks, Zod validation and ledger logic. npm workspaces connect the clients to this package. |
| `backend/saudamart` | Python 3.12/FastAPI marketplace API. HTTPX forwards caller sessions to Supabase SQL RPCs. Optional signed SMTP hook sends signup and recovery emails. |
| `supabase` | PostgreSQL migrations, row-level security (RLS), Auth, PostgREST and local Auth configuration. SQL and Supabase clients serve as the data layer. There is no ORM. |
| `backend/saudamart/research` | Parses structured CSV/text PDF into one record per supplier offer. FastEmbed runs BAAI/bge-small-en-v1.5 locally. PostgreSQL pgvector stores 384-dimensional vectors. Groq selects bounded server-side tools for tenant-scoped retrieval, deterministic PKR comparisons and cited drafts. |
| `examples/supplier-research` | Small fictional CSV sheets for manual testing. |
| `.github/workflows/check.yml` | Test/build workflow with embedded PostgreSQL, disposable Supabase and Chromium checks. |

Supabase Auth issues email/password sessions. The ledger and private inventory call Supabase directly. Marketplace and supplier research use FastAPI and caller-scoped RPCs, with business and branch roles enforced in SQL. Raw supplier files are discarded after parsing. Facts, vectors and draft evidence snapshots live in PostgreSQL. There is no document bucket, separate vector server, worker process or scheduler to start. Expiry and UTC usage windows are evaluated from database timestamps. [Supplier research architecture and limits](qa/supplier-research.md)

## 1. Install tools

1. Install Git for Windows, Node.js **24 LTS**, Python **3.12** (with the Windows Python launcher) and Docker Desktop with its WSL 2 backend. CI uses Node 24 and Python 3.12. The root package declares Node >=22.13, but use 24 to match CI. If WSL is absent, run `wsl --install` in Administrator PowerShell and reboot if prompted. Start Docker Desktop and accept its setup prompts. VS Code is optional. A browser and PowerShell are sufficient. Install native SDKs only for the [Android](ANDROID_BUILD_GUIDE.md) or [iOS](IOS_BUILD_GUIDE.md) path. [Docker Desktop on Windows](https://docs.docker.com/desktop/setup/install/windows-install/)
2. Open fresh PowerShell and check tools. Use `npm.cmd` and `npx.cmd` if PowerShell blocks the npm scripts. Docker must show both client and server.

   ```powershell
   git --version
   node --version
   npm.cmd --version
   py -3.12 --version
   wsl --status
   docker version
   ```

## 2. Clone and install packages

1. In a folder where you keep projects, run the following. Select the branch that contains the supplier and Pro migrations and these guides. The audited branch was `feature/pro-subscriptions`. After merging, use the actual release branch.

   ```powershell
   git clone https://github.com/SORSIUS/SaudaMart.git
   Set-Location SaudaMart
   git branch -a
   git switch feature/pro-subscriptions
   npm.cmd ci
   py -3.12 -m venv .venv
   .\.venv\Scripts\python.exe -m pip install -r backend/requirements-dev.txt
   npx.cmd --yes supabase@2.122.1 --version
   ```

2. Expect npm to install all workspaces from the root lockfile, pip to install the API and pytest, and Supabase CLI to print `2.122.1` (the CI pin). GitHub access is required if prompted. If pip cannot find a wheel, confirm you used Python 3.12 with `py -3.12 --version`. [Supabase CLI installation](https://supabase.com/docs/guides/local-development/cli/getting-started)

## 3. Start the database and apply migrations

1. With Docker running, use the repository root. First startup pulls several images. Supabase applies numbered migrations on initial setup, including pgvector and the promotional campaign.

   ```powershell
   npx.cmd --yes supabase@2.122.1 start
   npx.cmd --yes supabase@2.122.1 status
   docker exec supabase_db_saudamart psql -U postgres -Atc "select extname from pg_extension where extname='vector';"
   ```

2. Expect `vector` and locally displayed URLs for the Project API, Studio and Mailpit. Keep status output private because it can include privileged credentials. For an existing local stack after pulling schema changes, review and apply only pending migrations with `npx.cmd --yes supabase@2.122.1 migration up --local`. See [troubleshooting](TROUBLESHOOTING.md) if ports are occupied.
3. No general seed file is needed. For **catalog draft tests only**, seed the same canonical tea product used in CI, from the root:

   ```powershell
   docker exec supabase_db_saudamart psql -U postgres -v ON_ERROR_STOP=1 -c "insert into marketplace.products(canonical_code,name,pack_amount) select 'TEA100','Loose leaf tea','100 g' where not exists (select 1 from marketplace.products where canonical_code='TEA100');"
   ```

   Expect `INSERT 0 1` on the first run. The RAG examples are uploaded separately through the UI.

## 4. Configure the clients and API

1. From the root, on a fresh clone, copy the examples. If the target files already exist, edit them in place. Keep all `.env` files private.

   ```powershell
   Copy-Item frontend/web/.env.example frontend/web/.env
   Copy-Item frontend/mobile/.env.example frontend/mobile/.env
   Copy-Item backend/.env.example backend/.env
   ```

2. Fill the following values using `supabase status`. Use the Project API URL (normally `http://127.0.0.1:54321`) and its **publishable** or legacy **anon** key. All three must use the same Supabase instance. Vite may load overrides from `.env.local`. Check it if changes appear ineffective.

   | File | Values |
   | --- | --- |
   | `frontend/web/.env` | Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`. Leave `VITE_MARKETPLACE_API_URL` empty for the Vite development proxy to port 8100. |
   | `frontend/mobile/.env` | Set `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` for the optional native client. Replace the hostname for an emulator or phone as described in the mobile guide. |
   | `backend/.env` | Set `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` and `WEB_ORIGINS=http://localhost:5173`. For research, also set `GROQ_API_KEY` and `RESEARCH_SIGNING_KEY`. Keep `GROQ_MODEL=openai/gpt-oss-20b` unless you have verified a compatible tool-calling model. Leave the email-hook and SMTP settings blank locally. |

3. For supplier research, create an API key in your Groq account. The applicable limits and billing depend on that account. Generate a private signing key with the root command below, save it only in `backend/.env`, and keep it stable while testing draft approval. The first semantic request can download the model. To download upfront into the Python process's model cache, use the second command from `backend`. A successful call exits without an exception.

   ```powershell
   .\.venv\Scripts\python.exe -c "import secrets; print(secrets.token_hex(32))"
   Set-Location backend
   ..\.venv\Scripts\python.exe -c "from saudamart.research.providers import embedding_model; embedding_model()"
   ```

   [Groq API keys](https://console.groq.com/keys)

4. The Python settings read environment variables. Follow the [startup guide](RUNNING_THE_PROJECT.md) to explicitly load `backend/.env`. Never copy a Supabase service-role key, SMTP password, signing key or Groq key into either client.
