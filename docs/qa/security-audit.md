# SaudaMart security review

Reviewed December 8, 2026. The review covered web and mobile authentication, marketplace and Auth email APIs, the Supabase SQL and row-level security policies, build configuration, declared dependencies, and reachable Git history.

## Verified changes

| Severity | Finding | Result |
| --- | --- | --- |
| High | Marketplace permissions could outlive an Auth ban while an issued access token was still valid. | The migration checks current confirmation, ban and deletion state for profile and membership authorization. Database regressions cover retained identity, a ban, an expired ban and a soft deletion. |
| High prevention | A privileged Supabase key placed in a public environment field could be bundled. | Both client toolchains accept publishable and legacy anon keys and reject privileged or malformed configuration without printing the value. Build entry points were exercised with synthetic values. |
| Medium | Marketplace JSON had no application-level body limit. | The API rejects bodies that exceed 32 KiB before JSON parsing, including a body without a declared length. The signed email hook keeps its 64 KiB cap. |
| Medium | Default validation responses returned submitted values, and cache headers covered only some private responses. | Validation returns a generic message. Private API responses carry no-store, no-referrer, frame denial and MIME-sniffing protection. |
| Defense in depth | The built web page lacked a resource policy. | Production HTML limits scripts and styles to its origin, blocks object embedding, and permits API connections only to its own origin and configured service origins. The app still uses its standard Supabase browser session. |

The API accepts bearer credentials and forwards them to the configured Supabase project. PostgreSQL remains the authorization boundary for tenant and branch access. The signed account email hook verifies signatures before delivery, has timestamp coverage, and uses SMTP with certificate verification. Supplier research now accepts bounded CSV and structured text PDF inputs for owners. Raw bytes are discarded after parsing. See the [current release audit](pre-deployment-audit.md) for research controls and gates.

## Dependencies and history

- The declared FastAPI runtime requirements resolved without known advisories in the pip-audit review.
- The npm production-install audit returned 3 high and 16 moderate affected package entries. A compatible dry run proposed zero changes. The high chain is led by Zod 3 in the Expo CLI. A supported Expo and React Native upgrade should be validated together with native device builds. [Expo CLI tracking issue](https://github.com/expo/expo/issues/52470)
- A redacted scan covered 539 distinct text blobs from reachable Git refs using common private-key, provider-token, database connection and webhook patterns. Its single candidate was the historical account-email unit-test fixture. The fixture was replaced with a runtime-generated value in commit `cf55a73`. Local environment values were outside the Git-history scan.

## Production verification still needed

Apply the new migration to the hosted Supabase project through the normal migration process. The application migration covers marketplace access. For incident response on the older savings and personal inventory paths, use Supabase's session controls and token lifetimes as well. Confirm hosted Auth rate limits and allowed redirects in the dashboard, and verify that the API and web ingress use HTTPS. Enforce HSTS and `Content-Security-Policy: frame-ancestors 'none'` at the web host. Review ingress throttling using the deployment's traffic and replica counts. The repository review did not exercise those hosted controls or live SMTP delivery. [Supabase account and session guidance](https://supabase.com/docs/guides/auth/managing-user-data)

## GitHub emails

The failed emails identify `f77600d` and `74664e2`. The later browser-harness correction `e2517e7` passed, and the current `main` baseline `e3a971f` passed the full suite. [Corrected run](https://github.com/SORSIUS/SaudaMart/actions/runs/48007302102) · [Main run](https://github.com/SORSIUS/SaudaMart/actions/runs/48010631585)
