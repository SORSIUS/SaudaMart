# Supplier research setup and validation

Supplier research supports the shopkeeper choosing a delivered order within budget. SaudaMart retrieves the business's private evidence, compares equal product codes in integer paisa, and presents a source-cited draft for review.

```mermaid
flowchart LR
  U[Business desk] -->|Supabase session| A[FastAPI research]
  A -->|Parse supplier sheet| E[Local BGE embeddings]
  E -->|Fact rows and vectors| D[(Supabase pgvector)]
  A -->|Bounded tool calls and non-sensitive observations| G[Groq]
  G --> A
  A -->|Search exact codes or semantic candidates| D
  A -->|Compare and sign draft| D
  D -->|Cited draft and usage| U
```

## Run the tea scenario

1. Apply numbered Supabase migrations through `20261209000200_research_plan_admin.sql` and ensure the `vector` extension is installed in the `extensions` schema. Use the same Supabase project in the web build and FastAPI.
2. Install `backend/requirements.txt`. Configure `GROQ_API_KEY` and `RESEARCH_SIGNING_KEY` on the API server through your secret store. Set `GROQ_MODEL` if overriding the default `openai/gpt-oss-20b`. Generate a stable signing key with `python -c "import secrets; print(secrets.token_hex(32))"` and store it privately. Use the same key on each API replica. A key change invalidates older signed drafts. Prewarm the local BGE model with `python -c "from saudamart.research.providers import embedding_model; embedding_model()"` from `backend` when building the deployment image.
3. In the web Business desk, create or select a business and open **Supplier research**. Import both sample CSVs from `examples/supplier-research`.
4. Enter **Black tea 100 g**, **100 packs**, and **30000 PKR**. Leave the code blank to retrieve semantic candidates. Confirm `TEA100` and run again to compare exact offers. The winner is Example Supplier A for **Rs 25,920 delivered**, with Example Supplier B at **Rs 26,000** including its free carton.
5. Open the cited draft in **Recent research** and approve it as an owner or approver. Approval marks the draft for human follow-up. It does not place an order, reserve inventory, or contact a supplier.

## Source format and controls

- The CSV header is in the template and examples. Use one offer per exact product code per sheet, with delivery and available cartons reported by the supplier. A text PDF can contain one line per offer, using the same field order with a pipe delimiter and an `OFFER|` prefix. Example `OFFER|TEA100|Black tea 100 g|Supplier A|12|2880|1|0|0|20|0`. Source references show the CSV row or PDF page. Maximum 512 KiB, 100 offers, and 12 PDF pages. Scanned PDFs, arbitrary supplier layouts, and OCR are pending.
- Uploading the same filename replaces that sheet atomically and increments its revision. Deletion removes the indexed offers. Previous drafts retain their evidence snapshot for review, and approval refuses a draft with a deleted or changed source. Raw uploads are discarded after parsing.
- Owners import and delete documents. Owners and purchasers run research. Owners and approvers can approve drafts. All database operations recheck business membership and active account status. The tool runner allows three calls with no model-supplied tenant IDs or prices. Groq receives workflow observations without supplier names, source text, budget, or session credentials.
- Plans default to Free with 20 research runs, 12 import attempts per month, and five active sheets. Pro allows 200 runs, 80 imports and 20 active sheets. Quotas use UTC calendar months, and reservations count attempts, including provider failures. Recent runs record tool actions, provider token counts, and duration.
- A database operator grants the platform `ops` role to a named staff account after it has signed in. In the Business desk, that account can open **Research plan administration**, look up a business by name or ID, and grant time-limited Pro access or switch it back to Free. The admin response includes plan and usage totals without supplier records. Expiry returns the workspace to Free. Existing indexed sheets stay readable. Payment collection and self-service subscriptions require a billing provider and are pending.

## Hosted setup

Run Supabase CLI from the repository root. Review the migration preview before applying it to the intended project.

```sh
supabase login
supabase link --project-ref YOUR_PROJECT_REF
supabase db push --dry-run
supabase db push
```

On the backend host, install `backend/requirements.txt`, set the working directory to `backend`, and launch `python -m uvicorn saudamart.main:app --host 0.0.0.0 --port PORT` with the port assigned by the host. Provide `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `WEB_ORIGINS`, `GROQ_API_KEY`, and `RESEARCH_SIGNING_KEY` through its environment. Use the exact HTTPS web origin in `WEB_ORIGINS`.

On the web host, build the monorepo with `npm ci` and `npm run build`, then publish `frontend/web/dist`. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` to the same project and `VITE_MARKETPLACE_API_URL` to the HTTPS FastAPI origin, or proxy marketplace routes on the same origin. Configure the web URL in Supabase Auth so confirmation emails return to the deployed app. Run the tea scenario with a test workspace before sharing the link.

## Checks

Run `npm test`, `npm run test:db`, `npm run typecheck`, and `npm run build`. Run `python -m pytest -q tests/python` from `backend` in the project environment. CI runs the usual Supabase and Chromium checks, including dense-vector retrieval against disposable Supabase. Run the tea scenario after applying migrations to any hosted environment and before publishing a live link.
