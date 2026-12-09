# SaudaMart release verification

9 December 2026. Local QA used Windows, the existing Python 3.13 virtual environment, Node, Chrome and Edge. Native integration uses GitHub's disposable Linux Supabase, Mailpit, PostgreSQL with pgvector, and Chromium. Hosted tenant data was outside the test scope.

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
| PASSED | Backend regression | 68 Python tests, including new invalid upload, unavailable-tool and provider-throttling scenarios. Existing cases in this run were regressions. |
| PASSED | Live Groq smoke | One synthetic request used real BGE and Groq for retrieval, comparison and drafting. A supplied CSV offer yielded Rs 25,920 as expected. The retrieval adapter in this smoke used synthetic in-memory rows. |
| PASSED | Tablet subscription UI | Chrome and Edge at 768 px with fixture API responses. Invalid code, successful activation display, ranking control and cancellation all worked. No axe violations, horizontal overflow or page errors in the checked view. |
| NEEDS RETEST | Native release candidate | The connected native workflow is wired into Checks. See the [QA branch's runs](https://github.com/SORSIUS/SaudaMart/actions?query=branch%3Aqa%2Frelease-verification). |
| BLOCKED | Hosted and physical-device verification | Hosted signup and recovery emails, a production-origin live AI transaction with data, and Android/iOS device checks require a deployed staging build or test devices. |
| NOT TESTED | Cross-browser and load breadth | Safari/WebKit, Firefox, peak concurrent users, pgvector plans on a production-sized corpus, and latency or memory under sustained load remain unmeasured. |

## Security and performance

- Permission checks cover normal Free and Pro roles and isolated test identities. Invalid structured files are rejected before embedding, and provider errors do not disclose provider details in client responses. The agent's tool contract keeps tenant source text and caller tokens outside provider requests.
- The refreshed Python requirements audit found zero known advisories. `npm audit` still reports three high and 16 moderate advisories in the dependency tree, with a major Expo change offered for the direct Expo finding. Mobile dependency remediation remains open and needs its own compatibility pass.
- Six synthetic BGE passages took 0.803 s including model load from local cache. Ten warm queries took 0.036 s total. The live synthetic process took 4.26 s end to end including Python startup. These are single-host observations.

## Deployment gates

Apply the new migration to staging. Confirm HTTPS/CORS, real signup and recovery delivery, the Supabase/Auth project, signing-key configuration and a live synthetic procurement run from the deployed web app. Verify the relevant physical mobile devices and the expected production concurrency. The application currently prepares approved procurement drafts and promotional access. Payment transactions, checkout and OCR are outside the implemented scope.
