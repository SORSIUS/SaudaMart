# Docker and production builds

1. For routine Windows development, install Docker Desktop and use the repository's existing Supabase CLI stack. Start it from the repository root with `npx.cmd --yes supabase@2.122.1 start`. This creates networked containers and persistent volumes for Auth, API and PostgreSQL with pgvector. Use the printed Project API URL for clients. There is no separate vector image to add. Stop with `npx.cmd --yes supabase@2.122.1 stop`. See [local setup](LOCAL_SETUP.md).
2. For Linux containers on a cloud host, prepare the following **new deployment files** when you choose this path. The checkout has no application Dockerfiles or Compose file. Create `backend/Dockerfile` with the following content. It copies only pinned dependencies and API source, runs as an unprivileged user and prewarms the same model used at runtime. Build with outbound network access. If model prewarming fails, fix download access before deploying.

   ```dockerfile
   FROM python:3.12-slim
   ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 FASTEMBED_CACHE_PATH=/home/saudamart/model-cache
   WORKDIR /app
   COPY requirements.txt .
   RUN python -m pip install --no-cache-dir -r requirements.txt \
       && useradd --create-home --uid 10001 saudamart
   COPY saudamart ./saudamart
   USER saudamart
   RUN python -c "from saudamart.research.providers import embedding_model; embedding_model()"
   EXPOSE 8100
   CMD ["python","-m","uvicorn","saudamart.main:app","--host","0.0.0.0","--port","8100"]
   ```

   Create `backend/.dockerignore` with the following allowlist so local credentials and caches stay out of the build context.

   ```text
   **
   !Dockerfile
   !requirements.txt
   !saudamart/
   !saudamart/**
   **/__pycache__/
   ```

3. Static hosting can use `npm ci && npm run build` at the root instead of a web container. For OCI or a container-based web deployment, create the following **new** `frontend/web/Dockerfile`. Use the repository root as its build context for the workspaces. All build arguments are public.

   ```dockerfile
   FROM node:24-bookworm-slim AS build
   WORKDIR /src
   COPY . .
   RUN npm ci
   ARG VITE_SUPABASE_URL
   ARG VITE_SUPABASE_PUBLISHABLE_KEY
   ARG VITE_MARKETPLACE_API_URL
   RUN test -n "$VITE_SUPABASE_URL" \
       && test -n "$VITE_SUPABASE_PUBLISHABLE_KEY" \
       && test -n "$VITE_MARKETPLACE_API_URL" \
       && npm run build

   FROM nginx:stable-alpine
   COPY --from=build /src/frontend/web/dist/ /usr/share/nginx/html/
   ```

   Create a **new** root `.dockerignore` to allow only web build inputs. This also keeps ignored local Vite overrides out of the image.

   ```text
   **
   !package.json
   !package-lock.json
   !tsconfig.base.json
   !frontend/
   !frontend/web/
   !frontend/web/**
   !frontend/mobile/
   !frontend/mobile/package.json
   !packages/
   !packages/core/
   !packages/core/**
   !scripts/
   !scripts/public-supabase-key.cjs
   **/.env*
   **/node_modules/
   **/dist/
   ```

4. For a single-host deployment, create this **new** `compose.yaml` in the root. Create `backend/.env` from its example, pointing at hosted Supabase, and set the exact public web origin. In your shell set the three Vite values before running Compose. These settings configure the browser bundle and must be reachable from the browser. Compose publishes ports to the host loopback for the HTTPS proxy in the [OCI guide](ORACLE_DEPLOYMENT.md).

   ```yaml
   services:
     api:
       build: ./backend
       env_file: ./backend/.env
       ports:
         - "127.0.0.1:8100:8100"
       restart: unless-stopped
     web:
       build:
         context: .
         dockerfile: frontend/web/Dockerfile
         args:
           VITE_SUPABASE_URL: "${VITE_SUPABASE_URL:?set VITE_SUPABASE_URL}"
           VITE_SUPABASE_PUBLISHABLE_KEY: "${VITE_SUPABASE_PUBLISHABLE_KEY:?set VITE_SUPABASE_PUBLISHABLE_KEY}"
           VITE_MARKETPLACE_API_URL: "${VITE_MARKETPLACE_API_URL:?set VITE_MARKETPLACE_API_URL}"
       ports:
         - "127.0.0.1:8080:80"
       restart: unless-stopped
   ```

5. From the root, in Bash on Linux or after setting the equivalent `$env:NAME` values in PowerShell, run the following commands. API-only image for AWS is `docker build -t saudamart-api:local ./backend`. The web build embeds its configuration. Changing the API URL requires rebuilding the web image.

   ```bash
   export VITE_SUPABASE_URL='https://YOUR_PROJECT_REF.supabase.co'
   export VITE_SUPABASE_PUBLISHABLE_KEY='YOUR_PUBLIC_KEY'
   export VITE_MARKETPLACE_API_URL='https://api.example.com'
   docker compose config --quiet
   docker compose build api web
   docker compose up -d
   docker compose ps
   docker compose logs --tail 50 api web
   curl -fsS http://127.0.0.1:8100/health
   curl -fsSI http://127.0.0.1:8080/
   ```

   Expect two running services, JSON health and HTTP 200 from Nginx. `docker compose up -d --build` rebuilds after source changes. `docker compose up -d --force-recreate api` reloads runtime secrets after edits. `docker compose stop` stops containers and `docker compose down` removes them. Persistent records stay in the configured Supabase project. The API's cached model is baked into the image; there is no supplier upload volume. Avoid `docker compose config` without `--quiet` when secrets are present.

6. To troubleshoot a container talking to local Supabase in Docker Desktop, remember its own localhost resolves inside that container. For an optional Windows Docker smoke test use `host.docker.internal:54321` as the API container's Supabase hostname when the local gateway is reachable there. Browser build values must still be reachable from the browser. The simpler local path uses host Python and the Vite dev proxy. [Docker Desktop networking](https://docs.docker.com/desktop/features/networking/)
