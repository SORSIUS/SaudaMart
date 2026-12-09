# Host the SaudaMart web app on Netlify

1. Set up [hosted Supabase](PRODUCTION_SECURITY.md) and a persistent FastAPI host such as [AWS](AWS_DEPLOYMENT.md) or [OCI](ORACLE_DEPLOYMENT.md). Netlify serves generated static files. Keep the local embedding model and bounded research requests on FastAPI and the database, vector retrieval and Auth on Supabase.
2. In Netlify choose **Add new project → Import an existing project**, connect GitHub and select SaudaMart or your fork. Use the Git branch that contains the release. Configure the workspace from repository root so the root npm lockfile and shared package are available:

   | Setting | Value |
   | --- | --- |
   | Base directory | Blank (repository root). |
   | Package directory | `frontend/web` |
   | Build command | `npm run build` |
   | Publish directory | `frontend/web/dist` (relative to repository root). |
   | Node build environment | Set `NODE_VERSION=24`. |

   [Netlify monorepo builds](https://docs.netlify.com/build/configure-builds/monorepos/)
3. Add build variables `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, and `VITE_MARKETPLACE_API_URL` with the HTTPS API origin, no route suffix. Use staging values for deploy previews if enabled. The staging API and Supabase Auth must allow the exact preview host used for integration. Initiate the build. Expect Vite output at the publish directory and a working Netlify URL.
4. In Domain management add the custom hostname and follow Netlify's DNS instructions to enable HTTPS. Set FastAPI `WEB_ORIGINS` and Supabase Auth Site URL and redirects to match. Restart the API after changes and redeploy after changes to Vite values. Test signup, recovery, inventory, and Business desk with the published HTTPS hostname.
5. Push to the production branch to trigger continuous deployment. Check Deploys for build logs. Use the previous successful deploy to roll back the web bundle if the API/schema are compatible. See [CI/CD](CICD_GUIDE.md) for migration order and failure handling. [Netlify deploys](https://docs.netlify.com/deploy/create-deploys/)
