# SaudaMart bugs and fixes

## Pre-deployment follow-up

| Severity | Finding and root cause | Fix and verification |
| --- | --- | --- |
| Medium | Deleting an unavailable sheet ID using a valid workspace returned success despite matching no row. | The SQL operation now reports a scoped 404. Both directions in the independent-account test reject the request and retain the other tenant’s evidence. |
| Medium | Concurrent imports could check sheet capacity before either write committed. Source changes also did not share the approval lock. | Serialize import and delete writes on the workspace row. The regression launches two concurrent imports into one remaining slot and checks one success, one conflict, and five sheets. |
| Low | The browser stock test used an exact label selector that included nested option text in the local Playwright version. | Use the accessible combobox role and name. The complete Chromium flow passed. |
| High, open | The authenticated research write RPCs do not independently verify server provenance. The FastAPI path verifies draft signatures. | Keep trusted downstream use gated pending server-only write authorization or database-side verification. |

## Release verification, 9 December 2026

| Severity | Finding and root cause | Fix and verification |
| --- | --- | --- |
| Medium | Real BGE ranked an unrelated rice offer at 0.557 cosine similarity for a tea query. The database accepted suggestions at 0.55. | Migration `20261209000400` raises the suggestion cutoff to 0.65 and preserves exact-code lookup. The database regression accepts the requested code explicitly and omits an unrelated 0.60-scoring candidate from suggestions. |
| Medium | Document parsing ran outside the research semaphore. Multiple authorized uploads could parse files concurrently up to the application thread-pool limit. | Parsing and embedding share the existing two-slot admission control. The regression failed on the previous handler and passed with both steps holding a slot. Invalid inputs still return 422. |
| Low | A valid tool call with `usage: null` failed because token accounting expected an object. | Optional usage metadata is ignored when absent or malformed. Valid integer counters are still recorded. The provider-contract regression failed on the previous adapter and passed after the fix. |

Supplier relevance was checked on synthetic examples. A conservative threshold may require an exact code for a valid paraphrase. Hosted performance, SMTP delivery and device checks remain open in the [testing report](TESTING_REPORT.md).

The native Supabase check reproduced the tea scenario with real embeddings and confirmed that semantic lookup omits rice. The tablet supplier smoke initially stopped because its temporary fixture lacked subscription fields. Updating the fixture restored the check on Chrome and Edge without an application change. [Release candidate CI](https://github.com/SORSIUS/SaudaMart/actions/runs/48247050773)
