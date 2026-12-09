# Host the SaudaMart web app on Vercel

1. First deploy FastAPI on [AWS](AWS_DEPLOYMENT.md) or [OCI](ORACLE_DEPLOYMENT.md) and apply [hosted Supabase migrations](PRODUCTION_SECURITY.md). Record your HTTPS API origin and Supabase URL/public key. Vercel hosts the static client in this design. The stateful database, Auth and pgvector remain on Supabase, and the FastAPI process and local embedding model stay on the backend host.
2. In Vercel, sign in, choose **Add New → Project**, connect GitHub and import `SORSIUS/SaudaMart` or your fork. Authorize access to that repo. Select the release branch in the project's Git settings, once it contains the required web and API code. Enter these settings:

   | Setting | Value |
   | --- | --- |
   | Root Directory | Repository root (leave blank or use the default). The actual frontend package is `frontend/web`, built through the workspace. |
   | Framework Preset | Other, with build/output overrides. |
   | Node.js Version | 24.x. |
   | Install Command | `npm ci` |
   | Build Command | `npm run build` |
   | Output Directory | `frontend/web/dist` |

   The root includes the lockfile, shared source and configuration guard. [Vercel monorepo settings](https://vercel.com/docs/monorepos)
3. Add **Production** variables `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY` and `VITE_MARKETPLACE_API_URL` (e.g. `https://api.example.com`, without `/v1/marketplace`). For enabled Preview builds, set staging equivalents. In the staging API and Supabase Auth, allow the exact stable preview hostname you intend to test. Keep production secrets on the API host.
4. Click Deploy. Expect the build log to list Vite assets and the URL to open SaudaMart. In **Settings → Domains**, add your custom site domain and create the DNS records Vercel shows. Wait for HTTPS verification. Set that origin in FastAPI `WEB_ORIGINS` and Supabase Auth Site URL/allowed redirects, then restart the API if needed. Test `/health` on the API host, confirm signup and recovery and open Business desk. A static web deployment can succeed even with an invalid backend URL or a mismatched Supabase project.
5. Push to the production branch for a new deployment and use pull requests for previews. Edits to public build variables need a redeploy. Use a previous known-good deployment for web rollback after checking API compatibility. Coordinate the API and migration steps through [CI/CD](CICD_GUIDE.md). [Vercel Git deployments](https://vercel.com/docs/git/vercel-for-github)
