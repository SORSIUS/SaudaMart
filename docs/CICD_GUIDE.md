# CI/CD and automatic deployment

## 1. Use the checks already in the repository

1. In GitHub enable Actions. Review [Checks](../.github/workflows/check.yml). Pushes and pull requests run npm shared-unit tests, embedded PostgreSQL migrations and regressions, workspace type checks, the Vite build, Expo JS export and Python tests. The integration job starts disposable Supabase/Auth/Mailpit and runs real-session, marketplace, Chromium and supplier-vector checks. Those jobs never need your production database.
2. Protect your release branch with reviews and the Checks jobs. Make separate GitHub Environments for staging and production, with allowed branches, required approvals where available, and distinct credentials. Merge after checks pass. Keep live Groq usage in a controlled staging smoke test and retain the existing offline or mocked checks in CI.

## 2. Prepare a release pipeline

1. Bootstrap AWS with the [AWS guide](AWS_DEPLOYMENT.md) and container files from the [Docker guide](DOCKER_GUIDE.md). For an OCI pipeline, use the same tested container build and a restricted deployment identity on the VM, or pull immutable images from a registry. Vercel and Netlify can build the web automatically once connected. For a coordinated release with a schema change, use compatible code across releases or control when the frontend is promoted.
2. In GitHub's chosen Environment define vars `AWS_REGION`, `AWS_DEPLOY_ROLE_ARN`, `ECS_CLUSTER`, `ECS_SERVICE`, `SUPABASE_PROJECT_REF`, `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, `VITE_MARKETPLACE_API_URL`, `WEB_BUCKET` and `DISTRIBUTION_ID`. Define secrets `SUPABASE_ACCESS_TOKEN` and `SUPABASE_DB_PASSWORD`. Keep API runtime secrets in AWS Secrets Manager. Configure GitHub OIDC in AWS and restrict the role's trust to the intended repo and environment. Grant only the needed ECR, ECS, scoped PassRole, S3 upload and CloudFront invalidation permissions. [GitHub OIDC in AWS](https://docs.github.com/en/actions/how-tos/secure-your-work/security-harden-deployments/oidc-in-aws)
3. To make checks reusable without replacing their push/PR behavior, change `on: [push, pull_request]` in `.github/workflows/check.yml` to `on: [push, pull_request, workflow_call]`. Create the following **optional new** `.github/workflows/deploy-aws.yml`. Replace `main` with your protected release branch if different. Initially use a staging Environment and matching resource names to verify the workflow. This design runs checks before deployment even when manually dispatched. The existing checks may also run as a separate push job.

   ```yaml
   name: Release SaudaMart to AWS
   on:
     push:
       branches: [main]
     workflow_dispatch:
   permissions:
     contents: read
   concurrency:
     group: saudamart-release-production
     cancel-in-progress: false
   jobs:
     checks:
       uses: ./.github/workflows/check.yml
     deploy:
       if: github.ref == 'refs/heads/main'
       needs: checks
       runs-on: ubuntu-latest
       environment: production
       permissions:
         contents: read
         id-token: write
       env:
         ECS_CLUSTER: ${{ vars.ECS_CLUSTER }}
         ECS_SERVICE: ${{ vars.ECS_SERVICE }}
         VITE_SUPABASE_URL: ${{ vars.VITE_SUPABASE_URL }}
         VITE_SUPABASE_PUBLISHABLE_KEY: ${{ vars.VITE_SUPABASE_PUBLISHABLE_KEY }}
         VITE_MARKETPLACE_API_URL: ${{ vars.VITE_MARKETPLACE_API_URL }}
         WEB_BUCKET: ${{ vars.WEB_BUCKET }}
         DISTRIBUTION_ID: ${{ vars.DISTRIBUTION_ID }}
       steps:
         - uses: actions/checkout@v4
         - uses: actions/setup-node@v4
           with:
             node-version: 24
             cache: npm
         - run: |
             test -n "$VITE_SUPABASE_URL"
             test -n "$VITE_SUPABASE_PUBLISHABLE_KEY"
             test -n "$VITE_MARKETPLACE_API_URL"
             npm ci
             npm run build
         - uses: aws-actions/configure-aws-credentials@v4
           with:
             role-to-assume: ${{ vars.AWS_DEPLOY_ROLE_ARN }}
             aws-region: ${{ vars.AWS_REGION }}
         - uses: aws-actions/amazon-ecr-login@v2
           id: ecr
         - name: Publish API image
           env:
             REGISTRY: ${{ steps.ecr.outputs.registry }}
           run: |
             IMAGE="$REGISTRY/saudamart-api:$GITHUB_SHA-$GITHUB_RUN_ID-$GITHUB_RUN_ATTEMPT"
             docker build --platform linux/amd64 -t "$IMAGE" ./backend
             docker push "$IMAGE"
             printf 'DEPLOY_IMAGE=%s\n' "$IMAGE" >> "$GITHUB_ENV"
         - uses: supabase/setup-cli@v3
           with:
             version: 2.122.1
         - name: Migrate the target database
           env:
             SUPABASE_ACCESS_TOKEN: ${{ secrets.SUPABASE_ACCESS_TOKEN }}
             SUPABASE_DB_PASSWORD: ${{ secrets.SUPABASE_DB_PASSWORD }}
             SUPABASE_PROJECT_REF: ${{ vars.SUPABASE_PROJECT_REF }}
           run: |
             supabase link --project-ref "$SUPABASE_PROJECT_REF"
             supabase db push --linked --dry-run
             supabase db push --linked --yes
         - name: Update and verify ECS
           run: |
             OLD_TASK=$(aws ecs describe-services --cluster "$ECS_CLUSTER" --services "$ECS_SERVICE" --query 'services[0].taskDefinition' --output text)
             test "$OLD_TASK" != None
             echo "Previous task: $OLD_TASK"
             aws ecs describe-task-definition --task-definition "$OLD_TASK" --query taskDefinition |
               jq --arg image "$DEPLOY_IMAGE" '
                 {family,taskRoleArn,executionRoleArn,networkMode,containerDefinitions,
                  volumes,placementConstraints,requiresCompatibilities,cpu,memory,
                  runtimePlatform,ephemeralStorage} |
                 with_entries(select(.value != null)) |
                 (.containerDefinitions[] | select(.name == "api").image) = $image
               ' > "$RUNNER_TEMP/task.json"
             NEW_TASK=$(aws ecs register-task-definition --cli-input-json "file://$RUNNER_TEMP/task.json" --query taskDefinition.taskDefinitionArn --output text)
             aws ecs update-service --cluster "$ECS_CLUSTER" --service "$ECS_SERVICE" --task-definition "$NEW_TASK" > /dev/null
             aws ecs wait services-stable --cluster "$ECS_CLUSTER" --services "$ECS_SERVICE"
             LIVE_TASK=$(aws ecs describe-services --cluster "$ECS_CLUSTER" --services "$ECS_SERVICE" --query 'services[0].taskDefinition' --output text)
             test "$LIVE_TASK" = "$NEW_TASK"
             curl -fsS --retry 3 "$VITE_MARKETPLACE_API_URL/health"
         - name: Publish browser assets
           run: |
             aws s3 sync frontend/web/dist/assets "s3://$WEB_BUCKET/assets" --cache-control 'public,max-age=31536000,immutable'
             aws s3 cp frontend/web/dist/index.html "s3://$WEB_BUCKET/index.html" --cache-control 'no-cache' --content-type 'text/html'
             aws cloudfront create-invalidation --distribution-id "$DISTRIBUTION_ID" --paths '/' '/index.html'
   ```

4. For OCI automatic deployment, after checks and an approved staging rollout, have the release job connect via a verified SSH host key using a dedicated deploy credential. On the VM, fetch and check out the exact tested commit, inject host-managed settings, run the [Compose build/start commands](ORACLE_DEPLOYMENT.md), then verify both HTTPS URLs. Keep migration credentials in CI. If using an external static host, confirm the front end rebuilds from that commit with the intended environment.

## 3. Handle failed releases

1. Check Actions for the failing phase. A failed build/test blocks release. A migration failure requires reviewing the actual target history before any retry. If API health or ECS stabilization fails, inspect CloudWatch and the ECS service events. The web publish step runs only after the API check.
2. To rollback a bad ECS release, use the previously recorded task definition from the deployment log. From an operator shell with AWS access run:

   ```bash
   aws ecs update-service --cluster "$ECS_CLUSTER" --service "$ECS_SERVICE" --task-definition "$PREVIOUS_TASK_ARN"
   aws ecs wait services-stable --cluster "$ECS_CLUSTER" --services "$ECS_SERVICE"
   curl -fsS https://api.example.com/health
   ```

3. For AWS web rollback restore the previous S3 `index.html` version while its hashed assets remain present and invalidate the entry paths. Vercel and Netlify can restore a previous deployment via their deployment history. With a forward-only database change, verify the old code can use the new schema before switching. Restore a database backup only as part of a deliberate recovery, with downtime and data reconciliation planned.
4. Confirm the actual browser hostname works, authentication email returns to the right site, and the staged tea scenario works before closing a release. Keep the deployed commit, image digest, database migration set and test results.
