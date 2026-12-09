# Production configuration and security

## 1. Set up persistent services and environments

1. Create separate hosted Supabase projects for staging and production. Save each project URL, publishable key and database password in the appropriate place. In the dashboard confirm pgvector is available and installed in schema `extensions`. Apply the full numbered migrations in order. Use the CI-pinned Supabase CLI and verify the target before each command. Run from root in PowerShell:

   ```powershell
   npx.cmd --yes supabase@2.122.1 login
   npx.cmd --yes supabase@2.122.1 link --project-ref YOUR_PROJECT_REF
   npx.cmd --yes supabase@2.122.1 migration list --linked
   npx.cmd --yes supabase@2.122.1 db push --linked --dry-run
   npx.cmd --yes supabase@2.122.1 db push --linked
   ```

   Use `npx --yes` on Linux/macOS. Expect the dry run to list pending SQL and the push to finish successfully. Confirm it includes all migrations through `20261209000600_supplier_sheet_transactions.sql` for this branch. The hosted project's database password is for migration/operator access. Keep it out of runtime settings. Use a single migration job per environment. Test migrations with staging data first, back up before production and plan backward-compatible rollout where possible. [Supabase deployment workflow](https://supabase.com/docs/guides/deployment/managing-environments)
2. Use managed Supabase Auth, Data API and PostgreSQL together. RDS or OCI Database by itself does not supply the Auth, JWT and PostgREST surfaces used by the application. No vector credentials beyond the app's existing Supabase client and caller session are required. Supplier rows, vectors, quotas and draft snapshots are retained in the database. Raw files are temporary input, so production starts with no document bucket. Define a retention policy for snapshots before taking customer data. Enable database backups according to the project's recovery needs and test a restore into a separate project. [Supabase backup and restore](https://supabase.com/docs/guides/platform/backups)

## 2. Set configuration in the correct place

| Scope | Variables and values |
| --- | --- |
| API runtime | `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, and `WEB_ORIGINS` as comma-separated exact HTTPS site origins, without paths or trailing slash. |
| Supplier research secrets | `GROQ_API_KEY`, stable `RESEARCH_SIGNING_KEY`, and optional `GROQ_MODEL` override. Use the same signing key across API replicas. Key rotation invalidates signatures on previously prepared drafts. |
| Web build | `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, and `VITE_MARKETPLACE_API_URL=https://api.example.com`. These become public bundle values. Rebuild if they change. |
| Mobile build | `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY`. The native app talks directly to Supabase for its shipped features. |
| Optional HTTP email hook | `SUPABASE_SEND_EMAIL_HOOK_SECRET`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_USERNAME`, `SMTP_PASSWORD`, `SMTP_FROM_EMAIL`. Keep credentials on the server. |

1. Keep API secrets in the host's secret manager or protected deployment environment. Use publishable keys in clients and backend. Access still depends on the caller's Auth session and SQL policies. Keep migration credentials, access tokens, Groq keys, mail credentials and signing keys out of Git and deployment logs.
2. Configure Supabase Auth Site URL to the final web HTTPS URL and allow only needed callback URLs for that environment. Enable confirmation. Use reliable SMTP for real user emails. With Supabase-managed delivery, copy the code-based recovery contents from [recovery.html](../supabase/templates/recovery.html) into the hosted recovery email template. As an alternative use the app's signed HTTPS `/v1/auth/email-hook`; configure the sender, signing secret and outbound SMTP/TLS, then test signup and recovery. The API hook handles signup and password recovery. [Repository email-hook setup](../README.md#send-signup-and-recovery-emails-in-production)
3. Verify HTTPS on the web and API hostnames and mobile Supabase endpoint. Check browser CORS and the Vite-generated CSP with the final origins. Ensure hosts or edge proxies preserve Authorization and avoid caching personalized API or Auth responses.

## 3. Gate the release

1. Run the staging [manual tests](MANUAL_TESTING_GUIDE.md) across two unrelated users, two workspaces and separate branch roles. Verify owner/ops privileges, end-of-period downgrade, and quota enforcement. The public launch promotion grants 30 days once per workspace and owner per campaign, and there is no live payment collection. If the launch offer should be closed, have the database operator set `enabled=false` for `launch-pro` using the [promotion controls](qa/supplier-research.md#pro-subscriptions). Existing grants run until expiry.
2. Keep the API request restrictions in place. The marketplace middleware caps ordinary bodies at 32 KiB and research upload JSON at 768 KiB for base64 overhead. The parser caps decoded files at 512 KiB and validates structured content. Configure proxy limits to allow supported uploads. Add ingress request-rate controls (for example AWS WAF rate rules with monitored thresholds) before broad public access. Monthly plan limits and the two research slots per API process serve a different purpose. Tune at staging load and protect legitimate signup/email-hook traffic.
3. Limit logs to status, latency and identifiers needed for diagnosis. Avoid Authorization headers, uploaded contents, full bodies and provider credentials. Alert on 5xx rates, provider timeouts, DB resource pressure, quota spikes and backup or certificate failure. Correlate an API error with the web request and Supabase logs, then reproduce using test records.
4. Track what was deployed by commit and image digest. Keep previous known-good assets and API image available for rollback. Record a tested recovery procedure that covers Supabase data and Auth configuration, API secrets, TLS/DNS and a post-restore email and supplier smoke test. Evaluate whether to restrict public API documentation at the proxy before opening production; FastAPI currently exposes `/docs`, `/redoc` and `/openapi.json`.
