# Deploy SaudaMart with AWS and managed Supabase

## 1. Prepare the environment

1. Use a staging Supabase project first and follow the [production migration and Auth setup](PRODUCTION_SECURITY.md). Provision a Groq account/key and a stable draft signing key. Use one AWS Region near the Supabase region for ECS, ECR, ALB and CloudWatch. For this path you also need AWS access to configure IAM/networking, a domain you control and an AWS CLI identity with least-privilege publishing rights.
2. Required on AWS for this design are ECR (image registry), ECS Fargate (API process), an Application Load Balancer (public API HTTPS), Secrets Manager, CloudWatch and a static web host. This guide uses private S3 with CloudFront for the web. Vercel and Netlify can replace that static layer. Route 53 is optional if your registrar supports the necessary DNS records. App Runner or Elastic Beanstalk could host the same persistent API where available, with their own runtime, secret and health configuration. ECS gives explicit control over compute and deployment.
3. Keep Supabase Auth, Data API, PostgreSQL and pgvector together. This path needs no RDS instance, S3 supplier bucket, scheduled task or ECS worker. The S3 bucket below serves built web assets. Adding an object archive would require an app and authorization change.

## 2. Publish the API image

1. Create the backend Dockerfile and .dockerignore from the [Docker guide](DOCKER_GUIDE.md#docker-and-production-builds). Configure AWS CLI access with your organization's IAM login. From the repo root in Bash (Linux, WSL with Docker integration, or CI), set your region. Expect `get-caller-identity` to give the intended AWS account.

   ```bash
   export AWS_REGION='us-east-1'
   ACCOUNT_ID=$(aws sts get-caller-identity --query Account --output text)
   REGISTRY="$ACCOUNT_ID.dkr.ecr.$AWS_REGION.amazonaws.com"
   TAG=$(git rev-parse --short HEAD)
   aws ecr create-repository --repository-name saudamart-api --image-tag-mutability IMMUTABLE --region "$AWS_REGION"
   aws ecr get-login-password --region "$AWS_REGION" | docker login --username AWS --password-stdin "$REGISTRY"
   docker build --platform linux/amd64 -t "$REGISTRY/saudamart-api:$TAG" ./backend
   docker push "$REGISTRY/saudamart-api:$TAG"
   ```

   Create the repository once. Expect a pushed digest. For a repeated build of the same commit, reuse the image or give the new build a distinct immutable tag.

## 3. Configure ECS networking and runtime

1. In VPC, use two public subnets in different Availability Zones for the internet-facing ALB and private subnets for the Fargate tasks. Give tasks outbound HTTPS to Supabase and Groq through NAT, and access to ECR, CloudWatch Logs and Secrets Manager via NAT or appropriate VPC endpoints. Allow outbound SMTP/TLS only if using the application email hook. For a low-cost staging variant, ECS can use public subnets and a public IP with task ingress still restricted to the ALB security group.
2. Create an ALB security group allowing inbound 443 and optional 80 for redirect. Create an ECS task security group with inbound TCP 8100 from **only** the ALB security group. Create an IP target group using HTTP port 8100 and health path `/health`. Use ACM in the ALB's region to issue and DNS-validate a certificate for `api.example.com`.
3. In Secrets Manager, create separate secrets for the Groq and signing keys and any SMTP/hook secrets you use. In IAM, create an ECS task **execution role** with standard ECR and CloudWatch permissions and `secretsmanager:GetSecretValue` on those ARNs (plus `kms:Decrypt` for a customer-managed key). The app task role needs no AWS data permissions for this design. [ECS task execution role](https://docs.aws.amazon.com/AmazonECS/latest/developerguide/task_execution_IAM_role.html)
4. In ECS create a cluster and a Linux/X86_64 Fargate task definition with network mode `awsvpc`. Set container name `api`, image URI from step 2 and container TCP 8100. Start staging at 1 vCPU and 2 GiB and measure embedding throughput and memory before scaling. Set plain runtime variables and map each ECS secret environment variable to its secret ARN per [production configuration](PRODUCTION_SECURITY.md#2-set-configuration-in-the-correct-place). Enable `awslogs` with a CloudWatch log group and retention period. [ECS Secrets Manager injection](https://docs.aws.amazon.com/AmazonECS/latest/developerguide/secrets-envvar-secrets-manager.html)
5. Create a Fargate service with one desired task for staging, using the chosen subnets, task security group and ALB target group. Set HTTPS listener 443 to forward to the target group and HTTP listener 80 to redirect to HTTPS. Add a DNS alias/CNAME for the API hostname to the ALB, according to DNS provider rules. Allow the task a startup health grace period and enable ECS deployment circuit breaker with rollback. Confirm the target becomes healthy:

   ```bash
   curl -fsS https://api.example.com/health
   ```

   Expect `{"status":"ok"}`. A red target usually points to task startup, port, security group or image pull settings. [ECS with an Application Load Balancer](https://docs.aws.amazon.com/AmazonECS/latest/developerguide/alb.html)

## 4. Host the web build

1. Create a private S3 bucket (block all public access, enable versioning) and a CloudFront distribution. Use the S3 REST origin, enable Origin Access Control and apply CloudFront's generated bucket policy. Set default root object `index.html` and redirect viewers to HTTPS. Keep caching short for HTML and allow long caching of hashed assets. For a custom hostname, DNS-validate a CloudFront ACM certificate in **us-east-1**, add the alternate domain to the distribution and add its alias/CNAME in DNS. [CloudFront S3 origin access](https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/private-content-restricting-access-to-s3.html)
2. Set the final web origin on ECS and Supabase Auth. From the repo root in Bash build and publish using values from the same Supabase project as ECS. Upload assets before replacing the entry page. Keep prior assets available for rollback.

   ```bash
   export VITE_SUPABASE_URL='https://YOUR_PROJECT_REF.supabase.co'
   export VITE_SUPABASE_PUBLISHABLE_KEY='YOUR_PUBLIC_KEY'
   export VITE_MARKETPLACE_API_URL='https://api.example.com'
   export WEB_BUCKET='YOUR_PRIVATE_WEB_BUCKET'
   export DISTRIBUTION_ID='YOUR_CLOUDFRONT_DISTRIBUTION_ID'
   npm ci
   npm run build
   aws s3 sync frontend/web/dist/assets "s3://$WEB_BUCKET/assets" --cache-control 'public,max-age=31536000,immutable'
   aws s3 cp frontend/web/dist/index.html "s3://$WEB_BUCKET/index.html" --cache-control 'no-cache' --content-type 'text/html'
   aws cloudfront create-invalidation --distribution-id "$DISTRIBUTION_ID" --paths '/' '/index.html'
   ```

   Expect a successful upload and an invalidation ID. After the distribution and DNS changes propagate, open the web hostname. Test a signup, recovery, Business desk, and sample supplier comparison. If the browser reports CORS, compare its displayed origin with `WEB_ORIGINS` and check the Vite build values. AWS Amplify Hosting can take the same root build and publish `frontend/web/dist` with Git-triggered deploys if you prefer a managed web pipeline.

## 5. Operate and update

1. In CloudWatch configure log retention, alarms for unhealthy ALB targets, 5xx, high latency and ECS memory/CPU. Scale from real load and provider quota measurements. Use two or more production tasks for availability if load and budget warrant. Monitor Groq errors separately. The model is local to each task, so factor cold start and model memory into deployments.
2. Keep Supabase backups and a restore test. Use S3 versioning for entry-page rollback and immutable ECR images for API rollback. Rotate a secret by forcing a new ECS deployment after updating it. Set billing alerts and factor in ALB, Fargate, NAT, data transfer, CDN, log ingestion, Secrets Manager, Supabase and Groq.
3. Use the [CI/CD guide](CICD_GUIDE.md) to automate the build, push, ECS update and web release. Keep supplier uploads and personalized API responses out of CDN caching.
