# Rotating Savings Ledger

Project walkthrough and file reference • November 30, 2026

## How the project fits together

The React and Expo apps share the TypeScript account services, repositories and views’ data logic in packages/core. Both apps authenticate with Supabase. Repositories use each client’s session to read scheme data or call PostgreSQL functions. Access policies limit the visible rows to the user’s schemes. Owner-only operations validate the actor in SQL and record changes inside database transactions.

The FastAPI assistant is optional. It forwards the caller’s token to Supabase to fetch a scoped summary. Groq calls two functions to read it and review the round. The review calculates totals and retrieves matching excerpts from the versioned public guide. A final answer is returned with numeric evidence and source excerpts. The backend retains the provider key.

## Start with these paths

- Web starts in frontend/web/src/main.tsx and selects the account or workspace in App.tsx.
- Mobile starts in frontend/mobile/index.ts and renders frontend/mobile/src/App.tsx.
- Follow a ledger write from LedgerPanel to useLedger, then LedgerRepository, then the corresponding SQL function in supabase/migrations.
- Follow an assistant question from AssistantPanel to AssistantClient, the FastAPI ask route, LedgerAgent and GroqChat.
- Follow index creation from `index_guide.py` to `GuideIndex.py` and `backend/knowledge/savings-committee-guide.md`. During review, `round_review.py` computes the payout state, and `GuideIndex.search` returns cited guide sections.
- Use README.md for setup and docs/qa/test-report.md for the test matrix. The architecture PDF contains the diagrams.

## Working through a test session

- Start local Supabase, set the app’s environment values and launch the web workspace or Expo. Use disposable local accounts.
- Register two accounts and verify the emails in Mailpit. As owner, create a scheme and share an invitation code. Join as the other member.
- Open a round, record the contributions, undo and re-record one, then record the payout. Verify the member sees the same round and its audit history.
- Run npm test, npm run test:db, npm run typecheck, npm run build and the Expo export. Use the QA report for the live Supabase and browser commands.
- For the optional assistant, build the guide index, then run the backend tests with pytest. Select **Review latest round** and compare the result to the ledger and retrieved evidence. Live provider testing requires a Groq key on the server.

## Reading the file reference

The reference covers versioned project files. Each entry describes the file’s responsibility and lists named functions where they help navigate the code. Inline callbacks, generated dependencies and build outputs are omitted.

## Web application

- `frontend/web/.env.example`
  Lists the supported environment variables for this part of the project.
- `frontend/web/index.html`
  Defines the initial web document and loads the Vite entry point.
- `frontend/web/package.json`
  Declares npm workspaces, Node support, test commands and build entry points.
- `frontend/web/src/App.tsx`
  Starts the platform session, selects account or dashboard content, handles sign-out and hosts password recovery. Named functions include `App`.
- `frontend/web/src/assistant/AssistantPanel.tsx`
  Collects a ledger question, shows pending state, and displays the result or error. Named functions include `AssistantPanel`.
- `frontend/web/src/auth/AccountForm.tsx`
  Displays and submits sign-in or sign-up, then shows authentication feedback. Named functions include `AccountForm`, `submit` validates and submits form values.
- `frontend/web/src/auth/RecoveryForm.tsx`
  Requests a recovery email and collects the code and new password. Named functions include `RecoveryForm`.
- `frontend/web/src/config/assistant.ts`
  Creates a platform assistant client when configured.
- `frontend/web/src/config/client.ts`
  Creates the platform Supabase clients and recovery service. Mobile sessions use SecureStore.
- `frontend/web/src/ledger/LedgerPanel.tsx`
  Presents round status, personal dues and correction history, and offers owner-only ledger actions. Named functions include `LedgerPanel`.
- `frontend/web/src/ledger/PersonalDues.tsx`
  Renders the signed-in member’s outstanding amounts and due dates. Named functions include `PersonalDues`.
- `frontend/web/src/lifecycle/useRefreshOnResume.ts`
  Refreshes the active screen on web focus or reconnect, or on native app foreground. Named functions include `useRefreshOnResume`.
- `frontend/web/src/main.tsx`
  Mounts React in the web document and imports the stylesheet.
- `frontend/web/src/schemes/InvitationCode.tsx`
  Shows the invitation code and copies it on web or opens the share sheet on mobile. Named functions include `InvitationCode`, `copy` copies the code to the browser clipboard.
- `frontend/web/src/schemes/JoinForm.tsx`
  Validates and submits an invitation code with the member display name. Named functions include `JoinForm`, `join` redeems an invitation code.
- `frontend/web/src/schemes/MemberPanel.tsx`
  Lists scheme members and coordinates invitation tools, ledger and optional assistant. Named functions include `MemberPanel`.
- `frontend/web/src/schemes/SchemeDashboard.tsx`
  Loads the scheme picker, manages selection and creation, and shows the active scheme. Named functions include `SchemeDashboard`, `submit` validates and submits form values.
- `frontend/web/src/style.css`
  Defines web layout, color, typography, keyboard focus and responsive breakpoints.
- `frontend/web/tsconfig.json`
  Defines TypeScript settings and sources for this workspace.

## Mobile application

- `frontend/mobile/.env.example`
  Lists the supported environment variables for this part of the project.
- `frontend/mobile/app.json`
  Configures the Expo app identity, platforms and native bundle identifiers.
- `frontend/mobile/index.ts`
  Registers the root mobile component with Expo.
- `frontend/mobile/package.json`
  Declares npm workspaces, Node support, test commands and build entry points.
- `frontend/mobile/src/App.tsx`
  Starts the platform session, selects account or dashboard content, handles sign-out and hosts password recovery. Named functions include `App`.
- `frontend/mobile/src/assistant/AssistantPanel.tsx`
  Collects a ledger question, shows pending state, and displays the result or error. Named functions include `AssistantPanel`.
- `frontend/mobile/src/auth/AccountForm.tsx`
  Displays and submits sign-in or sign-up, then shows authentication feedback. Named functions include `AccountForm`, `submit` validates and submits form values.
- `frontend/mobile/src/auth/RecoveryForm.tsx`
  Requests a recovery email and collects the code and new password. Named functions include `RecoveryForm`.
- `frontend/mobile/src/config/assistant.ts`
  Creates a platform assistant client when configured.
- `frontend/mobile/src/config/client.ts`
  Creates the platform Supabase clients and recovery service. Mobile sessions use SecureStore.
- `frontend/mobile/src/ledger/LedgerPanel.tsx`
  Presents round status, personal dues and correction history, and offers owner-only ledger actions. Named functions include `LedgerPanel`.
- `frontend/mobile/src/ledger/PersonalDues.tsx`
  Renders the signed-in member’s outstanding amounts and due dates. Named functions include `PersonalDues`.
- `frontend/mobile/src/lifecycle/useRefreshOnResume.ts`
  Refreshes the active screen on web focus or reconnect, or on native app foreground. Named functions include `useRefreshOnResume`.
- `frontend/mobile/src/schemes/InvitationCode.tsx`
  Shows the invitation code and copies it on web or opens the share sheet on mobile. Named functions include `InvitationCode`, `share` opens the native share sheet.
- `frontend/mobile/src/schemes/JoinForm.tsx`
  Validates and submits an invitation code with the member display name. Named functions include `JoinForm`, `join` redeems an invitation code.
- `frontend/mobile/src/schemes/MemberPanel.tsx`
  Lists scheme members and coordinates invitation tools, ledger and optional assistant. Named functions include `MemberPanel`.
- `frontend/mobile/src/schemes/SchemeDashboard.tsx`
  Loads the scheme picker, manages selection and creation, and shows the active scheme. Named functions include `SchemeDashboard`, `submit` validates and submits form values.
- `frontend/mobile/src/ui/Button.tsx`
  Provides shared native button styling, roles and disabled feedback. Named functions include `Button`.
- `frontend/mobile/src/ui/theme.ts`
  Defines mobile styles and the palette used by native controls and panels.
- `frontend/mobile/tsconfig.json`
  Defines TypeScript settings and sources for this workspace.

## Shared TypeScript package

- `packages/core/package.json`
  Declares npm workspaces, Node support, test commands and build entry points.
- `packages/core/src/assistant/AssistantClient.ts`
  Sends a scoped question to FastAPI with the active Supabase token. Named functions include `ask` handles a scoped assistant request.
- `packages/core/src/assistant/useAssistant.ts`
  Tracks the question, loading, answer and error state for the assistant panel. Named functions include `useAssistant`, `ask` handles a scoped assistant request.
- `packages/core/src/auth/AccountService.ts`
  Normalizes and validates input, signs users in or up, and signs out the current session. Named functions include `authenticate` validates and submits sign-in or registration, `signOut` signs out the local session.
- `packages/core/src/auth/Credentials.ts`
  Defines Zod schemas for login and registration input.
- `packages/core/src/auth/PasswordRecovery.ts`
  Requests a recovery message, verifies an email code and changes the password. Named functions include `send` requests a recovery message, `reset` verifies the recovery code and updates the password.
- `packages/core/src/auth/errorMessage.ts`
  Turns unknown errors into messages suitable for app feedback. Named functions include `errorMessage`.
- `packages/core/src/auth/subscribeSession.ts`
  Subscribes to Supabase auth changes and returns unsubscribe cleanup. Named functions include `subscribeSession`.
- `packages/core/src/auth/useRecovery.ts`
  Coordinates the recovery request, verification and UI messages. Named functions include `useRecovery`, `submit` validates and submits form values.
- `packages/core/src/ledger/LedgerPanelProps.ts`
  Describes the scheme, user, membership and repository expected by each ledger view.
- `packages/core/src/ledger/LedgerRepository.ts`
  Reads rounds and calls the database procedures that open rounds, record payments, correct contributions and pay out. Named functions include `list` reads rows visible to the authenticated user, `open` opens a ledger round, `pay` records an eligible member contribution, `correctContribution` archives a recorded contribution before payout, `payout` records the fully funded payout.
- `packages/core/src/ledger/formatEntryAttribution.ts`
  Formats the timestamp and member responsible for a ledger action. Named functions include `formatEntryAttribution`.
- `packages/core/src/ledger/getOutstandingRounds.ts`
  Filters to a member’s unpaid eligible rounds and sorts them by due date. Named functions include `getOutstandingRounds`.
- `packages/core/src/ledger/getRoundStatus.ts`
  Classifies each round as collecting, ready for payout or paid out. Named functions include `getRoundStatus`.
- `packages/core/src/ledger/useLedger.ts`
  Loads ledger data, guards against stale reads and refreshes after mutations. Named functions include `useLedger`, `save` runs a mutation and refreshes the active view.
- `packages/core/src/schemes/MembershipRepository.ts`
  Reads the roster and invokes invitation creation, revocation and acceptance. Named functions include `list` reads rows visible to the authenticated user, `invite` asks for a fresh invitation, `revokeInvites` invalidates unused invitation codes, `join` redeems an invitation code.
- `packages/core/src/schemes/SchemeInput.ts`
  Validates scheme name, member display name and contribution amount.
- `packages/core/src/schemes/SchemeRepository.ts`
  Lists visible schemes and requests transactional creation. Named functions include `list` reads rows visible to the authenticated user, `create` validates input and calls the creation procedure.
- `packages/core/src/schemes/formatPKR.ts`
  Formats Pakistani-rupee labels with two decimal places. Named functions include `formatPKR`.
- `packages/core/src/schemes/useMembership.ts`
  Manages roster, refresh requests, invitation controls and feedback. Named functions include `useMembership`, `invite` asks for a fresh invitation, `revokeInvites` invalidates unused invitation codes.
- `packages/core/test/account.test.ts`
  Checks credential normalization and the recovery-service sequence.
- `packages/core/test/formatPKR.test.ts`
  Checks that displayed contributions and payouts preserve paisa.
- `packages/core/test/outstandingRounds.test.ts`
  Checks member eligibility, paid-round filtering and due-date order.
- `packages/core/test/roundStatus.test.ts`
  Checks each supported round progress label.
- `packages/core/tsconfig.json`
  Defines TypeScript settings and sources for this workspace.

## FastAPI application

- `backend/rotating_savings_ledger/Settings.py`
  Loads backend settings from environment variables or explicit test values.
- `backend/rotating_savings_ledger/__init__.py`
  Declares a Python package for imports.
- `backend/rotating_savings_ledger/agent/AskRequest.py`
  Validates the question and selected scheme identifier.
- `backend/rotating_savings_ledger/agent/LedgerAgent.py`
  Runs the two read-only tool calls in order and returns the model explanation with the computed review and retrieved sources.
- `backend/rotating_savings_ledger/agent/ReadLedgerTool.py`
  Declares the summary and round-review function schemas.
- `backend/rotating_savings_ledger/agent/round_review.py`
  Computes the payout state, exact collected and outstanding totals, and the guide topic for the selected round.
- `backend/rotating_savings_ledger/GuideIndex.py`
  Embeds the public operating guide and stores sections and vectors in SQLite. Reads the persisted index for cosine similarity searches.
- `backend/rotating_savings_ledger/index_guide.py`
  Builds the local guide index using the configured paths.
- `backend/rotating_savings_ledger/agent/__init__.py`
  Declares a Python package for imports.
- `backend/rotating_savings_ledger/clients/GroqChat.py`
  Sends provider requests and validates the message envelope before returning it. Named functions include `complete` sends a provider completion request.
- `backend/rotating_savings_ledger/clients/SupabaseLedger.py`
  Reads a scheme summary with the caller’s Supabase token. Named functions include `read_summary` loads the caller-authorized summary.
- `backend/rotating_savings_ledger/clients/__init__.py`
  Declares a Python package for imports.
- `backend/rotating_savings_ledger/create_app.py`
  Constructs FastAPI, configures CORS, stores settings, and registers routes. Named functions include `create_app` assembles the API and registers its routes.
- `backend/rotating_savings_ledger/main.py`
  Creates and exports the FastAPI application for Uvicorn.
- `backend/rotating_savings_ledger/routes/__init__.py`
  Declares a Python package for imports.
- `backend/rotating_savings_ledger/routes/ask.py`
  Validates assistant configuration, authorizes the ledger read, calls the agent and maps upstream failures to HTTP responses. Named functions include `ask` handles a scoped assistant request.
- `backend/rotating_savings_ledger/routes/health.py`
  Returns the FastAPI health response. Named functions include `health` reports that the API responds.

## Backend and browser testing

- `backend/tests/browser/web_smoke.py`
  Drives the account and ledger flows in Chromium, including accessibility checks when axe is supplied. Named functions include `new_context` creates an isolated browser context and optionally serves a built app inside the test, `email_message` looks up the confirmation or recovery message, `register` drives sign-up and email verification, `sign_in` signs in through the browser and waits for the dashboard, `serve_build` serves only files within the configured build folder, `forward_api`.
- `backend/tests/createDatabase.mjs`
  Bootstraps test PostgreSQL roles and applies migrations to an isolated database. Named functions include `createDatabase` applies schema migrations in an isolated test database, `auth`.
- `backend/tests/ledger.test.mjs`
  Checks payout rules, attribution, corrections and assistant summary visibility.
- `backend/tests/python/test_assistant.py`
  Tests authorization, tool sequencing, validated round selection and service errors with HTTP fixtures.
- `backend/tests/python/test_guide.py`
  Checks persisted SQLite vector lookups and deterministic round totals.
- `backend/tests/browser/workspace_contract.py`
  Exercises the built workspace and real FastAPI retrieval in Chromium against disposable Supabase and Groq fixtures.
- `backend/tests/schemes.test.mjs`
  Checks membership isolation and invitation creation, use and revocation.
- `backend/tests/supabase/confirmSignup.mjs`
  Polls Mailpit and redeems the signup confirmation link in local integration tests. Named functions include `confirmSignup` follows the confirmation URL from Mailpit.
- `backend/tests/supabase/sharedAccount.test.mjs`
  Exercises simultaneous and independent authenticated clients against the real data service.

## Database and auth configuration

- `supabase/config.toml`
  Configures the local Supabase project and auth email templates.
- `supabase/migrations/20261130000100_schemes.sql`
  Creates scheme and member storage, membership policies and transactional scheme creation. Named functions include `is_member` checks whether the current user belongs to the scheme, `create_scheme` creates a scheme and its owner membership atomically.
- `supabase/migrations/20261130000200_invitations.sql`
  Adds owner checking, invitation generation and one-time joining. Named functions include `is_owner` checks whether the current user owns the scheme, `invite_member` issues a single-use code, `join_scheme` consumes an active code and creates membership.
- `supabase/migrations/20261130000300_ledger.sql`
  Adds rounds, snapshots, payments, payouts, policies and guarded ledger writes. Named functions include `open_round` snapshots members and assigns a round number, `record_payment` records one contribution per eligible member, `record_payout` locks the round and records a payout after funding.
- `supabase/migrations/20261130000400_agent_summary.sql`
  Returns a bounded aggregate summary for the assistant. Named functions include `agent_ledger_summary` selects read-only aggregate round data under the caller’s access rules.
- `supabase/migrations/20261130000500_ledger_relationships.sql`
  Adds foreign keys needed by PostgREST’s nested ledger reads.
- `supabase/migrations/20261130000600_entry_attribution.sql`
  Records the authenticated owner on new contributions and payouts. Named functions include `record_payment` records one contribution per eligible member, `record_payout` locks the round and records a payout after funding.
- `supabase/migrations/20261130000700_revoke_invites.sql`
  Allows owners to invalidate their scheme’s unused invitations. Named functions include `revoke_scheme_invites` invalidates selected-scheme unused invites.
- `supabase/migrations/20261130000800_contribution_corrections.sql`
  Archives corrected contributions, protects paid-out rounds and makes retries safe. Named functions include `correct_contribution` archives the original payment under its stable entry ID.
- `supabase/templates/recovery.html`
  Supabase email template for password recovery codes.

## Documentation and diagrams

- `docs/architecture/Rotating-Savings-Ledger-Architecture.pdf`
  Contains the backend, frontend and database relationship diagrams.
- `docs/architecture/backend.dot`
  Graphviz source for the backend boundary and call flow.
- `docs/architecture/erd.dot`
  Graphviz source for the schema relationship diagram.
- `docs/architecture/frontend.dot`
  Graphviz source for the frontend architecture.
- `docs/development/Rotating-Savings-Ledger-Project-Guide.pdf`
  Printable project walkthrough and file reference.
- `docs/development/project-guide.md`
  Editable source for this project guide.
- `docs/qa/test-report.md`
  Maps functional and non-functional requirements to verification results and limitations.

## Repository configuration

- `.github/workflows/check.yml`
  Runs JavaScript, database, build, and Python checks in GitHub Actions.
- `.gitignore`
  Excludes dependencies, build outputs, local environment files and caches.
- `LICENSE`
  Defines the repository license.
- `README.md`
  Explains setup, architecture, development commands and starting each app.
- `backend/.env.example`
  Lists the supported environment variables for this part of the project.
- `backend/requirements-dev.txt`
  Adds pytest to the backend runtime requirements.
- `backend/requirements.txt`
  Pins the Python runtime packages.
- `package-lock.json`
  Pins the complete npm dependency graph for npm ci.
- `package.json`
  Declares npm workspaces, Node support, test commands and build entry points.
- `tsconfig.base.json`
  Shares TypeScript compiler settings across workspaces.
