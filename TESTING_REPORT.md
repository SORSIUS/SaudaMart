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
