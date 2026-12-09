# SaudaMart release verification

9 December 2026. Local QA used Windows, the existing Python 3.13 virtual environment, Node, Chrome and Edge. Native integration used GitHub's disposable Linux Supabase, Mailpit, PostgreSQL with pgvector, and Chromium. All three Checks jobs passed for the exact code candidate `3fd7b7f`. Hosted tenant data was outside the test scope. [Release candidate CI](https://github.com/SORSIUS/SaudaMart/actions/runs/48247050773)

## Gap analysis before execution

| Status | Evidence and priority |
| --- | --- |
| PASSED previously | The Pro candidate `f566504` had green Checks for signup, recovery, invitations, stock consistency, workspace isolation, promo redemption and cancellation. Database fixtures covered expiration and Free quota enforcement. The prior local run reported 61 Python, 8 SQL and 8 shared tests. [Pro candidate CI](https://github.com/SORSIUS/SaudaMart/actions/runs/48211475138) |
| FAILED previously, FIXED | Earlier marketplace Chromium harness problems were addressed before the green candidate run. The Windows embedded database has previously failed on dense-vector fixtures. Native Supabase verified dense vectors and is the appropriate integration environment. |
| NOT TESTED at baseline | A single upload-to-approval path with genuine embeddings and native pgvector, relevance with unrelated products, rejected file boundaries, invalid provider tool choice and throttling, and tablet subscription UI. |
| NEEDS RETEST | Python and SQL regressions after the research changes. Native CI validates migration order, real tenant roles, the connected supplier flow and the existing browser smoke against the release candidate. |
| BLOCKED | Local native Supabase requires Docker and the Supabase CLI, which were unavailable on this Windows host. Hosted release checks require a staged deployment and test accounts. |

## New results

| Status | Check | Result |
| --- | --- | --- |
| FIXED | Limits and optional model metrics | Two Python regressions failed on the prior code and passed after the fixes. |
| FIXED | Irrelevant supplier suggestion | Measured with the installed BGE model and retested using the database migration and a 0.60 similarity fixture. The exact-code control passed. |
| PASSED | Automated regression and builds | 68 Python tests, 8 embedded database tests and 8 shared TypeScript tests. Seven Python cases were new. The database relevance assertion extended an existing case. Fresh Linux CI passed TypeScript checks, the production web build and Expo exports. |
| PASSED | Live Groq smoke | One synthetic request used real BGE and Groq for retrieval, comparison and drafting. The best offer total was Rs 25,920. The retrieval adapter in this smoke used synthetic in-memory rows. |
| PASSED | Tablet browser coverage | Chrome and Edge at 768 px with fixture API responses. Both passed subscription feedback and controls, supplier upload, product confirmation, citation display, approval, deletion and plan administration. No axe violations, horizontal overflow or page errors in the checked views. |
| FAILED, FIXED | Initial tablet supplier harness | The legacy fixture omitted the current subscription shape. The browser check passed after the fixture was brought in line with the API. Application code was unaffected. |
| PASSED | Native supplier workflow | New test ran FastAPI against disposable native Supabase and real BGE, with a deterministic model transport. Verified semantic relevance, exact-code evidence, Rs 25,920 and Rs 26,000 quoted totals, row citations, signed approval, tenant and staff restrictions, expired source revision rejection, deletion and no-context handling. Pro cost-per-pack ranking worked after cancelling renewal, and usage tracked the runs. |
| PASSED | Existing native and browser workflows rerun | Fresh migrations, two independent Supabase sessions, signup and password reset through Mailpit, workspace and role authorization, stock concurrency, promo redemption and cancellation, and browser checks passed. These runs were regressions against the new SQL candidate. |
| BLOCKED | Hosted and physical-device verification | Hosted signup and recovery emails, a production-origin live AI transaction with data, and Android/iOS device checks require a deployed staging build or test devices. |
| NOT TESTED | Cross-browser and load breadth | Safari/WebKit, Firefox, peak concurrent users, pgvector plans on a production-sized corpus, and latency or memory under sustained load remain unmeasured. |

## Security and performance

- Permission checks cover normal Free and Pro roles and isolated test identities. Invalid structured files are rejected before embedding, and provider errors do not disclose provider details in client responses. The agent's tool contract keeps tenant source text and caller tokens outside provider requests.
- A redacted scan of 628 distinct reachable text blobs returned the previously documented historical email-test fixture. Checked that the three environment files are ignored. The scan covered known credential patterns.
- The refreshed Python requirements audit found zero known advisories. npm reported three high entries and 16 moderate entries. The high dependency chain traces to Expo CLI and its nested Zod 3 dependency. The app's shared Zod is 4.6.7. npm suggested a breaking Expo downgrade, so mobile toolchain remediation remains open. [Expo upstream issue](https://github.com/expo/expo/issues/52470)
- Six synthetic BGE passages took 0.803 s including model load from local cache. Ten warm queries took 0.036 s total. The live synthetic process took 4.26 s end to end including Python startup. FastAPI reached loopback readiness in 2.42 s. Twenty health requests across four workers had a 2.5 ms median and 6.0 ms maximum. These measurements are limited to this host and fixture.

## Deployment gates

The verified candidate is ready for staging. Production sign-off requires applying the migration, checking HTTPS/CORS, verifying hosted signup and recovery delivery, and running a synthetic procurement request through the deployed web app with live Groq. Mobile release sign-off also needs physical devices and dependency remediation. The application currently prepares approved procurement drafts and provides promotional access. Payment transactions, checkout and OCR are outside the implemented scope.

## Windows installation and verification follow-up

9 December 2026. Installed Python 3.12.16 and the pinned dependencies in the project virtual environment after preserving the old environment. Installed Docker Desktop per user, Supabase CLI 2.122.1, Android SDK 36 and Eclipse Temurin JDK 17. Used an isolated Supabase stack with fresh migrations and disposable test accounts. The live Groq request used sample supplier sheets.

| Check | Result |
| --- | --- |
| FastAPI regression and HTTP smoke | 70 tests passed. Uvicorn served health, OpenAPI and Swagger and accepted the configured browser CORS preflight. |
| Native Supabase and Chromium | Auth session, marketplace tenant and branch permissions, Pro, native pgvector retrieval and Chromium smoke passed. The Windows retry kept API connections alive during the synchronous BGE subprocess. The browser test now selects Movement by its accessible combobox role. |
| Live model and persistence | FastAPI indexed the two sample CSVs with BGE and pgvector. Groq orchestrated the cited comparison. Sample totals were Rs 25,920 and Rs 26,000. Human approval persisted in the local workspace. |
| Deployment build rehearsal | Built both documented Docker images from a clean source snapshot. The API returned healthy JSON and Nginx returned HTTP 200 for the web build. Validated the pinned Supabase flags and parsed the Bash snippets. |
| Android emulator smoke | Booted an API 36 virtual device on Windows WHPX. Verified SaudaMart sign-in and private inventory navigation through Expo Go for SDK 55 against disposable Supabase. An isolated ADB server and a fresh boot recovered the first emulator transport stall. |
| Android native packages | A clean short-path checkout built a test-signed APK and AAB targeting Android API 36. APK verification passed with apksigner. Jarsigner verified the AAB and reported a self-signed certificate and streaming manifest warnings. The standalone APK install check was interrupted by a recurring ADB timeout. Production signing and Play Console validation require release credentials. |

## Final pre-deployment audit

| Status | Check | Result |
| --- | --- | --- |
| PASSED | Reused baseline evidence | Reused eight shared unit tests, TypeScript checking, both Expo JS exports, local Docker image checks, live Groq approval flow, Android artifacts and Expo Go sign-in. Client dependency inputs were unchanged. |
| FAILED | Initial two-account run | A foreign sheet ID under the caller's workspace returned 204 while leaving the sheet intact. |
| FIXED AND VERIFIED | Sheet authorization and transaction boundaries | The database now reports a scoped 404. PostgreSQL serializes same-workspace sheet mutations. Two simultaneous imports into one remaining slot produced one success and one conflict. |
| FAILED | First migration draft under PGlite | Replacing the import body in place triggered a WebAssembly runtime error during the stale-approval test. The baseline passed. |
| FIXED AND VERIFIED | Final migration and regressions | Kept the existing import in a private function and added an authorized locking wrapper. Eight embedded database tests and 70 Python tests passed. A fresh native Supabase stack applied every migration. |
| PASSED | Two independent users | Separate Auth display names and inventory, concurrent ingestion with the same filename, exact and semantic queries for foreign evidence, distinct draft identifiers, citations and no-store responses. After one owner deleted their sheet, the other had five owned 384-dimensional offers. Operator inspection showed zero orphan offers and no authenticated access to the internal import function. |
| PASSED | Native RAG and SaaS | Auth, marketplace/RAG and browser were rerun after the changes to the shared authorization and test paths. The native fixture recorded a 1.65 s first import and 0.06 s warm semantic run, and the marketplace integration completed in 8.15 s. These are local fixture observations. |
| PASSED | Dependency scan completed | npm reported 3 high and 16 moderate entries, with zero critical. The existing Expo/CLI dependency chain is still open. |
| BLOCKED | Hosted, iOS and device sign-off | No authorized staging deployment, production Android signing credentials, physical devices or macOS/Xcode builder were available. Standalone APK install remained unverified after ADB stopped responding. |
| NOT TESTED | Operational limits | Sustained load and memory, large vector corpus, hosted throttling, callback and email delivery, and a backup restore. Conversation history and persistent agent memory are absent. |

See the [requirements matrix and isolation design](docs/qa/pre-deployment-audit.md) for go/no-go criteria. The previous test-signed Android artifacts remain in the sibling `tmp/saudamart-verification/artifacts` directory. The backend migration does not change the native app.
