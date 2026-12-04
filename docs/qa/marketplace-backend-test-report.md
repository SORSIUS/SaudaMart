# Marketplace backend test report

## Milestone 1 on 3 December 2026

The slice implements DFD process **1.0 Accounts and access** and the identity, verification and audit tables in the ERD. The migrations add a private marketplace schema and public RPCs. FastAPI forwards the caller's Supabase token and publishable key to those RPCs. Reviewer assignments are operator-managed, with verification evidence reviewed out of band for this slice.

| Step | Check | Result |
| --- | --- | --- |
| 1. Fresh database | Apply every existing migration plus the two marketplace migrations in order to embedded PostgreSQL | Passed |
| 2. Verified profile and workspace | Deny unconfirmed email, bootstrap profile, create owner atomically, retry the same creation key, reject changed payload | Passed |
| 3. Tenant and role isolation | Cross-business reads stay empty, owner mutations are denied to outsiders, anonymous callers cannot execute RPCs | Passed |
| 4. Staff lifecycle | Email-bound invite, acceptance retry, branch-grant scope, revoke invite and membership, and fresh invite after revocation | Passed |
| 5. Capability review | Only assigned reviewers can decide. An approved case blocks resubmission, a rejected case can be resubmitted, and reasons remain private | Passed |
| 6. API contract | All 11 routes, validated inputs, forwarded caller token, error mapping, private invite response and CORS | Passed |
| 7. Regressions | 10 database, 44 Python and 6 shared TypeScript tests, plus workspace typechecks | Passed locally and in CI |
| 8. Build and environment | Web build, Android and iOS exports, and Python dependency consistency | Passed locally |
| 9. Real Supabase smoke | Email confirmation, two concurrent creation requests, separate staff/outsider sessions, branch checks and revocation through live FastAPI | Passed in the [disposable Supabase job](https://github.com/SORSIUS/SaudaMart/actions/runs/47088397756/job/144190521427) |
| 10. Existing browser workflow | Chromium sign-in, recovery and savings ledger regression against the disposable stack | Passed in the same job |

Local Python verification shared the existing Starlette TestClient guidance warning about the httpx adapter. The Windows checkout used embedded PostgreSQL and HTTP fixtures for these runs. Docker and the Supabase CLI were unavailable on that host. No hosted database was migrated.

## Reproduce locally

From the repository root, install JavaScript dependencies with npm ci. Run npm run test:db, npm test and npm run typecheck. In backend, activate a Python 3.12 virtual environment, run python -m pip install -r requirements-dev.txt, then python -m pytest -q tests/python.

For the real-stack test, start a disposable Supabase instance, run supabase migration up --local, and run the FastAPI command in the README. Confirm email in the local Mailpit inbox. Set SAUDAMART_SUPABASE_URL, SAUDAMART_SUPABASE_PUBLISHABLE_KEY and SAUDAMART_MAILPIT_URL from supabase status, plus SAUDAMART_MARKETPLACE_API_URL (for example http://127.0.0.1:8100), then run npm run test:marketplace:supabase from the root. The script requires local URLs and creates disposable accounts and business data.

## Verify operator assignment

1. Sign in as a verified business owner. Create the business and submit a buy_trade or sell request. Record the response case ID.
2. Sign in with a separate verified reviewer account and call GET /v1/marketplace/me once. Record the returned user ID.
3. In the disposable database SQL editor, an operator grants the reviewer role and assigns the case. Replace both UUID values with the IDs from the two sessions.

```sql
insert into marketplace.platform_roles (user_id, role)
values ('11111111-1111-1111-1111-111111111111', 'reviewer')
on conflict (user_id, role) do update set active = true;

update marketplace.verification_cases
set assigned_to = '11111111-1111-1111-1111-111111111111'
where id = '22222222-2222-2222-2222-222222222222'
  and status = 'pending';
```

4. With the reviewer token, list GET /v1/marketplace/review/verifications and PUT /v1/marketplace/review/verifications/{case_id} with a decision and private reason. Then check the capability in the owner's GET /v1/marketplace/me response.
5. Try the same review route with the owner token. It should return 403. A reviewer who is a current member of that business is also denied.

## Next milestone

Catalog and delivery rules build on verified seller capability and branch scope. Quotes, purchase approval, stock reservation and fulfillment follow that slice. Supplier-document ingestion, vector search and AI tool orchestration follow the transactional backend.

## Backend cleanup

The current suite retains 3 marketplace database tests, 28 FastAPI and signed-email tests, and 6 shared client tests. These passed locally, with TypeScript checks and the web build. The previous milestone counts above refer to its historical test run.

The disposable CI browser step uses `backend/tests/browser/auth_smoke.py` for signup, independent sessions, recovery, and desktop and 390px accessibility checks. The marketplace FastAPI integration test remains part of the same disposable-stack job.

## Retest on 4 December 2026

- Passed 3 PostgreSQL tests, 29 Python tests, 6 shared client tests, TypeScript checks, the Vite production build, Android and iOS exports, and `pip check`.
- Verified that an invalid Supabase success response returns HTTP 502 and that private account and verification reads send `Cache-Control: no-store`.
- Confirmed the prior cleanup commit's [full CI run](https://github.com/SORSIUS/SaudaMart/actions/runs/47097928153) passed the disposable Supabase and Chromium checks.
- The production npm audit reported 3 high and 3 moderate entries in the Expo dependency chain, including inherited parent-package entries. The installed Expo 55 patch and its CLI are the newest published for that range. The fixes for the nested [Zod](https://github.com/advisories/GHSA-mrhx-c7xc-m3w5), [glob](https://github.com/advisories/GHSA-qxr8-q827-836c) and [minimatch](https://github.com/advisories/GHSA-c859-jr93-m5j4) advisories require versions outside the installed parents' ranges. The audit's forced Expo downgrade was left unapplied.
