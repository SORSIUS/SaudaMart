# SaudaMart Software Requirements Specification

> Historical savings-project reference. The paths and commands below refer to [commit d07f75c](https://github.com/SORSIUS/SaudaMart/tree/d07f75c4e15b64d86b3d3447812c69f5384afcd8). For the current backend, use the [marketplace test report](../qa/marketplace-backend-test-report.md).

SaudaMart helps organizers and members of rotating savings committees track who owes, who contributed, and whether each round is ready for payout in a shared ledger.

## Scope and roles

- **Organizer.** Creates a PKR scheme, manages invitations, opens rounds, and records or corrects ledger entries.
- **Member.** Joins a scheme using an invitation, follows the shared ledger, and sees personal outstanding contributions.
- **Service operator.** Configures the shared Supabase project, deploys the client and API, indexes the public operating guide, and manages server credentials.

Members make payments outside the app. The organizer selects an eligible payout recipient. The web and mobile apps use the same accounts and records.

## Functional requirements

| ID | Requirement | Acceptance check |
| --- | --- | --- |
| FR-01 | Register with a display name, email, password, and password confirmation. Verify the email, sign in, sign out, and recover a password using an emailed code. | Reject mismatched passwords and verify signup, confirmation, and recovery with a test inbox. Verify a second client can sign in with the same account. |
| FR-02 | Create a scheme with a display name and fixed positive contribution in PKR. List schemes where the user belongs. | Create a scheme and check the organizer is its first member. Sign in as an outsider and confirm the scheme is unavailable. |
| FR-03 | The organizer can issue, share, and revoke expiring single-use invitations. Redeeming a valid code adds a member. | Redeem once, reject reuse, reject a revoked code, and verify revocation preserves existing memberships. |
| FR-04 | The organizer can open a round with a due date. The round captures its eligible membership and contribution amount. | Open a round, join with a new member, and confirm only the original participants appear in that round. |
| FR-05 | The organizer can record one contribution per eligible member and one payout to an eligible recipient after full funding. | Reject writes by members and premature payouts. Check concurrent contribution attempts result in one entry and that the payout matches the funded amount. |
| FR-06 | The organizer can correct a contribution before payout. Preserve the original record and actor, and ignore an old correction retried against a replacement entry. | Record, undo, record again, and retry the old correction. Confirm the replacement remains and further corrections fail after payout. |
| FR-07 | Show round progress and payment attribution. My Ledger shows the signed-in member’s contributions, dues sorted by due date, payouts received, and payment history for the selected scheme. Provide refresh and a paid-round filter. | Verify a recorded contribution moves from due to contributed, an undo restores the due, and a payout appears only in the recipient’s personal history. Refresh from both clients. |
| FR-08 | Review the latest round with one action, or answer a question about the recent ledger. The assistant reads the scoped summary, uses a tool to calculate totals and retrieve guide passages, then explains the result. | Verify both tool calls run in order, the review shows exact collected and outstanding amounts, and the UI renders only citations returned by retrieval. Exercise empty ledgers and older rounds outside the summary window. |
| FR-09 | Build a persistent vector index from the public operating guide and serve relevant source excerpts. | Rebuild the index, search by meaning, and verify the result references the corresponding guide section. An irrelevant query should produce no guide evidence. |
| FR-10 | Provide a publicly reachable web app with account access and a reachable FastAPI endpoint over HTTPS. | Open the released URL in a fresh browser, verify sign-up and recovery emails, and complete a two-account ledger and assistant demonstration. Release verification is pending. |
| FR-11 | Track private stock by product with a unit, PKR unit price, optional product code, quantity and low-stock threshold. Search by name or code and record stock in or out. | Create and edit a product, find it by code, adjust its stock, and verify the low-stock indicator. Reject negative stock, duplicate account codes, and changes from another account. |

## Non-functional requirements

| ID | Requirement | Acceptance check |
| --- | --- | --- |
| NFR-01 | Keep scheme data isolated using Supabase row-level security and authorize ledger writes inside transactional SQL functions. | Attempt direct reads and writes as an outsider, member, and organizer. Confirm a denied assistant request never reaches Groq or the knowledge search. |
| NFR-02 | Keep provider secrets on the backend. Send Groq the question and authorized, aggregate round facts. Keep private ledger rows out of the guide index. | Inspect the tool payload for tokens and identifiers, and verify that the only indexed material is the versioned public Markdown guide. |
| NFR-03 | Preserve financial accuracy across tools and displays. | Use decimal arithmetic in the review and two decimal places in the clients. Verify a contribution of PKR 1,500.25 and a two-person total of PKR 3,000.50. |
| NFR-04 | Support keyboard navigation, a visible focus indicator, accessible labels and status feedback, and a layout without horizontal overflow at a 390px viewport. | Exercise the signed-in flow at desktop and phone widths and scan it with axe. Verify native accessibility on a device before release. |
| NFR-05 | Handle invalid model output, missing guide index, and upstream failures without revealing service internals. Bound provider calls to three per request. | Exercise invalid tool arguments, denied access, rate limiting, and a missing index. Verify the ledger is usable with the assistant disabled. |
| NFR-06 | Keep builds reproducible and track third-party advisories. | Install pinned dependencies, run JavaScript, SQL and Python checks, build the web app, and export both mobile bundles. Record advisory severity and release blockers in the QA report. |

## Course brief acceptance

| Criterion | Evidence | State |
| --- | --- | --- |
| Real problem | Committee organizer and member workflows, dues, contribution history and payout visibility | Implemented |
| Agentic AI | Read-only autonomous round review with two Groq function calls and a final explanation | Implemented. Live Groq verification pending |
| RAG | Six chunks from the operating guide, BGE text embeddings, persisted SQLite vector search and cited passages | Implemented and exercised locally |
| SaaS | Shared email authentication, scheme isolation, responsive client and deployed HTTPS URL | App and isolation implemented. Hosted setup and live URL pending |
| Code only | TypeScript clients, Python assistant, SQL migrations and automated tests | Implemented |

The [README](../../README.md) covers setup and the service boundaries. The [QA report](../qa/test-report.md) distinguishes automated checks, service fixtures and live integration.
