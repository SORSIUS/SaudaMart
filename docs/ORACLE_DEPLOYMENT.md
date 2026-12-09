# Deploy SaudaMart on Oracle Cloud Infrastructure

1. Create an OCI tenancy and compartment, a hosted Supabase project and a Groq account. Follow [production configuration](PRODUCTION_SECURITY.md) for migrations, Auth and provider keys. Use an Ubuntu 24.04 LTS **x86-64** Compute VM to match the reference Linux image builds and Python wheels. Select a shape with enough memory to build containers and run the embedding model, then measure in staging. Do not count on capacity or free-tier availability. Keep OCI Database and Object Storage optional. Supabase provides the runtime database, Auth, PostgREST and pgvector. Parsed supplier facts are backed up with Supabase. [OCI instance setup](https://docs.oracle.com/en/learn/first-oci-linux-instance/index.html)
2. In OCI create or choose a VCN with a public subnet, an Internet Gateway and a subnet route for `0.0.0.0/0` to the gateway. Allocate a public IP, preferably reserved for stable DNS. Use an NSG to allow TCP 22 from your trusted IP/CIDR and TCP 80/443 from the internet. Allow outbound traffic required for package/image downloads, certificate issuance, Supabase and Groq. Check the subnet security list as well as the VM host firewall. Leave 8100, 8080, and database ports closed externally. Create `app.example.com` and `api.example.com` A records pointing to the public IP. Add AAAA records only with working IPv6.
3. Add your SSH public key when creating the instance. Connect from Windows PowerShell or Linux, then run the Linux commands on the Ubuntu VM. The `ubuntu` login applies to the selected Ubuntu image.

   ```bash
   ssh -i PATH_TO_YOUR_PRIVATE_KEY ubuntu@YOUR_PUBLIC_IP
   sudo apt-get update
   sudo apt-get install -y git docker.io docker-compose-v2 caddy
   sudo systemctl enable --now docker
   sudo docker compose version
   git clone https://github.com/SORSIUS/SaudaMart.git
   cd SaudaMart
   git switch feature/pro-subscriptions
   ```

   Select your actual release branch if merged. Private Git repositories need a read-only deploy key or other credential. If the Ubuntu repositories lack the Compose plugin, use the official Docker Ubuntu installation method, including `docker-compose-plugin`, and avoid mixing package sources. [Docker Engine for Ubuntu](https://docs.docker.com/engine/install/ubuntu/)
4. Prepare the files from the [Docker guide](DOCKER_GUIDE.md). Copy `backend/.env.example` to `backend/.env`, run `chmod 600 backend/.env` and populate the runtime values. Set `WEB_ORIGINS=https://app.example.com`. For a repeatable release, commit the Dockerfiles, ignore files and Compose template on your deployment branch with public placeholders only. Supply the public build inputs on the VM as follows:

   ```bash
   export VITE_SUPABASE_URL='https://YOUR_PROJECT_REF.supabase.co'
   export VITE_SUPABASE_PUBLISHABLE_KEY='YOUR_PUBLIC_KEY'
   export VITE_MARKETPLACE_API_URL='https://api.example.com'
   sudo --preserve-env=VITE_SUPABASE_URL,VITE_SUPABASE_PUBLISHABLE_KEY,VITE_MARKETPLACE_API_URL docker compose up -d --build
   curl -fsS http://127.0.0.1:8100/health
   curl -fsSI http://127.0.0.1:8080/
   ```

   Expect JSON health and web HTTP 200. The model prewarm requires outbound downloads during image build. Use OS file permissions and a privileged operator for the environment file, or populate it through an authorized OCI Vault integration. Keep it outside repositories and shared VM snapshots.
5. Use `sudoedit /etc/caddy/Caddyfile` and replace the sample content with the following using your own true hostnames. Caddy terminates HTTPS and forwards to the loopback ports.

   ```caddyfile
   app.example.com {
       reverse_proxy 127.0.0.1:8080
   }
   api.example.com {
       reverse_proxy 127.0.0.1:8100
   }
   ```

   ```bash
   sudo caddy validate --config /etc/caddy/Caddyfile
   sudo systemctl enable --now caddy
   sudo systemctl reload caddy
   curl -fsS https://api.example.com/health
   curl -fsSI https://app.example.com/
   ```

   Expect trusted certificates and HTTP success after DNS propagates and certificate validation can reach the VM. If cert issuance fails, check public DNS, OCI ingress, host firewall and Caddy logs. [Caddy automatic HTTPS](https://caddyserver.com/docs/automatic-https)
6. In Supabase Auth set the front-end URL and configure real email delivery. Test signup, Business desk and the [supplier scenario](MANUAL_TESTING_GUIDE.md#b-supplier-evidence-and-retrieval). Use `sudo docker compose logs --tail 100 api web` and `sudo journalctl -u caddy -n 100 --no-pager`. Set OCI Monitoring alarms for the instance and disk, and track public endpoint status. Add ingress rate controls appropriate to your production setup. Keep release tags or images for rollback, VM boot volume backups for host recovery, and Supabase backups for actual application data. Restrict backup access. OCI Object Storage is optional for encrypted operator exports under a retention policy. The runtime has no bucket integration.
7. To update, pull the chosen release on the VM, migrate Supabase first using the production guide, then repeat the Compose build and smoke tests. Keep the previous source SHA and public build configuration. For single-VM rollback, redeploy the previous compatible commit and rerun smoke tests. Plan for interruption during in-place updates. A second origin and load balancer can support rolling releases.

## Platform comparison

| Platform | Frontend | API and AI | Persistent data | Scaling, cost and upkeep |
| --- | --- | --- | --- | --- |
| AWS | S3/CloudFront or Amplify | Persistent ECS tasks with local BGE and outbound Groq | Keep managed Supabase | Managed scaling and redundancy available. Several services, IAM and network boundaries to operate. Include ALB, NAT, task, log and transfer charges. |
| Vercel | Git preview and static Vite deploy | Connect to external persistent FastAPI | Keep managed Supabase | Low frontend maintenance. Compare build, bandwidth and plan limits. Backend scales on its own host. |
| Netlify | Git preview and static Vite deploy | Connect to external persistent FastAPI | Keep managed Supabase | Low frontend maintenance. Compare build/traffic allowances and billing alongside external API cost. |
| OCI | Nginx behind Caddy, or an external static host | VM/container with BGE cache and outbound Groq | Keep managed Supabase | Single-VM setup is straightforward. You own patching, uptime and scaling. Check shape availability, volume costs, transfer and backups. |

For a course demo, use managed Supabase with Vercel or Netlify for the web, and one HTTPS OCI host or an existing container host for the API. Use the AWS ECS design when you need redundancy, deployment rollback and managed scaling. Budget for Supabase and Groq on every path. An app workspace's Pro entitlement is independent of hosting plans. [AWS pricing](https://aws.amazon.com/pricing/) · [OCI pricing](https://www.oracle.com/cloud/price-list/) · [Vercel pricing](https://vercel.com/pricing) · [Netlify pricing](https://www.netlify.com/pricing/)
