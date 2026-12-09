# Run and verify SaudaMart

## 1. Start services in order (Windows PowerShell)

1. Start Docker Desktop, then open Terminal A at the repository root. Supabase containers keep running after the start command returns.

   ```powershell
   npx.cmd --yes supabase@2.122.1 start
   npx.cmd --yes supabase@2.122.1 status
   ```

2. In Terminal B at the root, enter `backend`. The loader below accepts the repository's simple `NAME=value` format and ignores comments and blank lines. Put values on a single line with no wrapping quotes. Keep this terminal open. The startup message shows port 8100.

   ```powershell
   Set-Location backend
   Get-Content .env | ForEach-Object {
       if ($_ -match '^\s*([A-Z_][A-Z0-9_]*)\s*=(.*)$') {
           [Environment]::SetEnvironmentVariable($Matches[1], $Matches[2].Trim(), 'Process')
       }
   }
   ..\.venv\Scripts\python.exe -m uvicorn saudamart.main:app --host 127.0.0.1 --port 8100 --reload
   ```

3. In Terminal C, from the root, start the web client. Open the printed URL, expected to be `http://localhost:5173`. Keep this terminal open.

   ```powershell
   npm.cmd run dev -w @saudamart/web -- --strictPort
   ```

4. Optional Terminal D, from the root, starts Expo for the existing mobile app. Configure device routing first using the [Android guide](ANDROID_BUILD_GUIDE.md) or [iOS guide](IOS_BUILD_GUIDE.md).

   ```powershell
   npm.cmd run start -w @saudamart/mobile
   ```

## 2. Check the URLs and logs

1. Use `http://localhost:5173` for the UI. Open the Mailpit and Studio URLs printed by Supabase (usually ports 54324 and 54323). Use Mailpit to confirm local registration and read password reset codes. The database and vector search are part of the Terminal A stack.
2. From another PowerShell window, check the API. Expect a response with `status: ok`. This checks the process. Use the Business desk to verify database access and a supplier test to verify AI.

   ```powershell
   Invoke-RestMethod http://127.0.0.1:8100/health
   Start-Process http://127.0.0.1:8100/docs
   ```

   FastAPI also serves `/redoc` and `/openapi.json` on port 8100. Marketplace requests use `/v1/marketplace`.
3. Watch Uvicorn and Vite output in their terminals. For database errors, run `docker logs --tail 50 supabase_db_saudamart`. Browser developer tools → Network shows request status. Keep tokens and response bodies private.

## 3. Stop and rebuild

1. Press Ctrl+C in Terminals B, C and D. From the root run `npx.cmd --yes supabase@2.122.1 stop` to stop Supabase while retaining local data. Restart in the same order. Reopen the API terminal and reload its environment after editing `backend/.env`. Restart Vite and Expo after client environment changes.
2. After pulling a code change, run `npm.cmd ci` if the lockfile changed and `.\.venv\Scripts\python.exe -m pip install -r backend/requirements-dev.txt` if the Python pins changed. Apply pending SQL migrations as in [local setup](LOCAL_SETUP.md).
3. Build the static site with `npm.cmd run build` from root. Expect `frontend/web/dist/index.html` and hashed assets. Vite's development proxy is unavailable on a static host. Set an absolute production API URL before building. Optional native JS export is `npm.cmd run export -w @saudamart/mobile`; it bundles assets for both platforms. Use the native guides for signed packages.

## 4. Project checks

1. Run from the root. The JavaScript and embedded database tests do not require running Supabase.

   ```powershell
   npm.cmd test
   npm.cmd run test:db
   npm.cmd run typecheck
   npm.cmd run build
   Push-Location backend
   ..\.venv\Scripts\python.exe -m pytest -q tests/python
   Pop-Location
   ```

2. For disposable Supabase smoke tests, copy the local public values and Mailpit URL into this PowerShell session. Start the API and apply the canonical product seed from [local setup](LOCAL_SETUP.md) before the marketplace test. Put the project virtual environment first on PATH for these commands. The marketplace test starts a Python subprocess for the native pgvector and BGE scenario. Expect the Node test runner to report passing signup/session and marketplace scenarios.

   ```powershell
   $env:Path = "$(Resolve-Path .\.venv\Scripts);$env:Path"
   $env:SAUDAMART_SUPABASE_URL = 'http://127.0.0.1:54321'
   $env:SAUDAMART_SUPABASE_PUBLISHABLE_KEY = '<local publishable or anon key>'
   $env:SAUDAMART_MAILPIT_URL = 'http://127.0.0.1:54324'
   $env:SAUDAMART_MARKETPLACE_API_URL = 'http://127.0.0.1:8100'
   npm.cmd run test:supabase
   npm.cmd run test:marketplace:supabase
   ```

   Substitute the actual URLs printed by the CLI. If the Windows marketplace test returns `ECONNRESET` after the BGE subprocess, restart the local Uvicorn command from step 2 with `--timeout-keep-alive 120` and retry. The Chromium and dense-vector test sequence is in [Checks](../.github/workflows/check.yml).
