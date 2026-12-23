# Nexora AI – AWS EC2 Production Deployment Guide

This guide covers deploying **Nexora AI – Employee AI Assistant** on **AWS EC2 (`t3.small`, Ubuntu 24.04 LTS)** with **Docker Compose**, **Docker Hub** (Spring Boot backend), **GitHub Container Registry (GHCR)** (Python RAG + worker), **GitHub Actions (OIDC + AWS SSM)**, **Caddy (HTTPS)**, **DuckDNS**, and **Cloudflare Pages** (React/Vite frontend).

---

## 1. Architecture Summary

- **Frontend**: React/Vite on **Cloudflare Pages** (`https://nexora-ai-assistant.pages.dev`)
- **Reverse Proxy & TLS**: **Caddy 2** on EC2 (`https://nexora-ai-assistant.duckdns.org`)
- **Backend API**: Spring Boot 3.3.5 (`${DOCKERHUB_USERNAME}/nexora-ai-backend:<commit-sha>`)
- **RAG & Worker**: FastAPI (`uvicorn --workers 1`) + Redis Streams worker (`ghcr.io/<owner>/nexora-ai-rag:<commit-sha>`)
- **Cache**: Redis 7 Alpine (AOF persistence, password-protected, internal `cloud` network only)
- **External Managed Services**: Neon PostgreSQL (pgvector), Supabase Private Storage (`employee-documents`), Google Gemini API

---

## 2. Region Comparison & Estimated Monthly Costs

### `ap-south-1` (Mumbai) vs `us-east-1` (N. Virginia)

| Factor | `ap-south-1` (Mumbai) | `us-east-1` (N. Virginia) |
|---|---|---|
| `t3.small` On-Demand | ~$0.0224/hr (~$16.35/mo) | ~$0.0208/hr (~$15.18/mo) |
| 20 GB `gp3` EBS | ~$0.0912/GB-mo (~$1.82/mo) | ~$0.08/GB-mo (~$1.60/mo) |
| Public IPv4 (Elastic IP) | ~$0.005/hr (~$3.65/mo) | ~$0.005/hr (~$3.65/mo) |
| **Estimated Total / mo** | **~$21.82/mo** | **~$20.43/mo** |
| Latency to India users | **Low (~15–40 ms)** | Higher (~180–240 ms) |
| Latency to Neon / Supabase | Depends on Neon/Supabase region | Low if Neon/Supabase are in US-East |

**Recommendation**: Choose the region closest to your Neon database and primary users. If your Neon/Supabase projects are in `us-east-1`, use `us-east-1` (~$20.43/mo) to minimize DB query latency. If your users are in India and Neon/Supabase are in Singapore/Mumbai, use `ap-south-1` (~$21.82/mo).

### AWS Billing, Credits & Billing Alerts

- **No Free Tier Assumption**: Do not assume `t3.small`, `gp3` EBS, or Elastic IPv4 are covered by AWS Free Tier. Budget for **~$20.43/mo** (`us-east-1`) or **~$21.82/mo** (`ap-south-1`) as paid resources, and check your own AWS Billing console for any eligible credits or Free Tier terms.
- **Public IPv4**: AWS charges ~$0.005/hr (~$3.65/mo) for any public IPv4 address (ephemeral or Elastic). Use an **Elastic IP** so DuckDNS and Let's Encrypt do not break on reboot.
- **Billing Alerts (Required)**:
  1. Open **AWS Billing and Cost Management** -> **Budgets** -> **Create budget**.
  2. Set a **Monthly cost budget** (e.g., `$5` or `$25`) with email alerts at **50%**, **80%**, and **100%**.

---

## 3. Docker Hub & GHCR Setup (Free Plan)

1. **Docker Hub** (Free plan allows **1 private repository**):
   - Create a **private** repository named `nexora-ai-backend`.
   - Create a Personal Access Token (**Account Settings -> Security -> New Access Token**) with **Read & Write** permissions.
2. **GitHub Container Registry (GHCR)** (Free unlimited private packages):
   - `deploy-cloud.yml` pushes `ghcr.io/<lowercase-owner>/nexora-ai-rag:<sha>` using `GITHUB_TOKEN`.
   - After the first push, verify package visibility is **Private** under **GitHub Profile/Org -> Packages -> nexora-ai-rag -> Package settings**.
   - Create a **Fine-grained Personal Access Token** (or classic PAT with `read:packages` scope only) as `GHCR_READ_TOKEN` for EC2 pulls and manual rollbacks so EC2 never depends on a short-lived workflow `GITHUB_TOKEN` and no tokens are passed through SSM command parameters.

---

## 4. AWS EC2, IAM & OIDC Setup

### 4.1 EC2 Instance Profile (for SSM)
1. In **AWS IAM -> Roles -> Create role**:
   - Trusted entity: **AWS service** -> **EC2**.
   - Attach policy: **`AmazonSSMManagedInstanceCore`**.
   - Name: `NexoraEC2SSMRole`.

### 4.2 Launch EC2 Instance
1. **AMI**: Ubuntu Server **24.04 LTS (HVM)**, `x86_64` (`amd64`).
2. **Instance type**: `t3.small` (2 vCPU, 2 GB RAM).
3. **Storage**: `20 GB gp3`.
4. **IAM instance profile**: `NexoraEC2SSMRole`.
5. **Security Group**:
   - Inbound: `80/tcp` (`0.0.0.0/0`), `443/tcp` (`0.0.0.0/0`).
   - Do **not** open `22/tcp`, `6379/tcp` (Redis), `5432/tcp` (Postgres), `8081/tcp`, or `8000/tcp`.
6. **Elastic IP**: Allocate an Elastic IP and associate it with the EC2 instance.

### 4.3 GitHub OIDC Provider & IAM Role
1. In **AWS IAM -> Identity providers -> Add provider**:
   - Type: **OpenID Connect**
   - Provider URL: `https://token.actions.githubusercontent.com`
   - Audience: `sts.amazonaws.com`
2. Create IAM Role `NexoraGitHubDeployRole` with **Custom trust policy** (replace `<ACCOUNT_ID>`, `<OWNER>`, `<REPO>`):
   ```json
   {
     "Version": "2012-10-17",
     "Statement": [
       {
         "Effect": "Allow",
         "Principal": {
           "Federated": "arn:aws:iam::<ACCOUNT_ID>:oidc-provider/token.actions.githubusercontent.com"
         },
         "Action": "sts.amazonaws.com:AssumeRoleWithWebIdentity",
         "Condition": {
           "StringEquals": {
             "token.actions.githubusercontent.com:aud": "sts.amazonaws.com",
             "token.actions.githubusercontent.com:sub": "repo:<OWNER>/<REPO>:environment:cloud-production"
           }
         }
       }
     ]
   }
   ```
3. Attach inline least-privilege policy to `NexoraGitHubDeployRole` (replace `<REGION>`, `<ACCOUNT_ID>`, `<INSTANCE_ID>`):
   ```json
   {
     "Version": "2012-10-17",
     "Statement": [
       {
         "Effect": "Allow",
         "Action": "ssm:SendCommand",
         "Resource": [
           "arn:aws:ec2:<REGION>:<ACCOUNT_ID>:instance/<INSTANCE_ID>",
           "arn:aws:ssm:<REGION>::document/AWS-RunShellScript"
         ]
       },
       {
         "Effect": "Allow",
         "Action": [
           "ssm:GetCommandInvocation",
           "ssm:ListCommandInvocations"
         ],
         "Resource": "*"
       }
     ]
   }
   ```

---

## 5. EC2 Host Bootstrap (Ubuntu 24.04 LTS)

Connect to the EC2 instance using **AWS Console -> EC2 -> Connect -> Session Manager** (no SSH needed), then run:

```bash
# 1. Configure 2 GB swapfile (safety buffer for 2 GB RAM)
sudo fallocate -l 2G /swapfile
sudo chmod 600 /swapfile
sudo mkswap /swapfile
sudo swapon /swapfile
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab

# 2. Install Docker Engine & Docker Compose v2
sudo apt-get update
sudo apt-get install -y ca-certificates curl python3
sudo install -m 0755 -d /etc/apt/keyrings
sudo curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
sudo chmod a+r /etc/apt/keyrings/docker.asc
echo \
  "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/ubuntu \
  $(. /etc/os-release && echo "$VERSION_CODENAME") stable" | \
  sudo tee /etc/apt/sources.list.d/docker.list > /dev/null
sudo apt-get update
sudo apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin

# 3. Create deployment directory
sudo mkdir -p /opt/nexora-ai
sudo chmod 700 /opt/nexora-ai
```

### Secure `.env.cloud` Transfer
- Never commit `.env.cloud` to Git or bake it into Docker images.
- In AWS Session Manager (or via temporary restricted `scp`), write `/opt/nexora-ai/.env.cloud` with `chmod 600 /opt/nexora-ai/.env.cloud`.
- Ensure `.env.cloud` includes:
  - `DOCKERHUB_USERNAME=<your-dockerhub-username>`
  - `DOCKERHUB_TOKEN=<your-dockerhub-read-only-or-rw-pat>`
  - `GHCR_OWNER=<lowercase-github-owner>`
  - `GHCR_READ_TOKEN=<your-github-pat-with-read:packages-only>`
  - `INSTALL_ONNX=false`
  - `UVICORN_WORKERS=1`
  - All existing Neon, Supabase, Gemini, Redis, JWT, Encryption, DuckDNS, Cloudflare, and OAuth variables.

### DuckDNS IP Mapping
Update `nexora-ai-assistant.duckdns.org` in DuckDNS to point to your AWS **Elastic IP** before running the first deployment so Caddy can obtain a Let's Encrypt certificate.

---

## 6. GitHub Secrets & Variables (`cloud-production` Environment)

### Secrets
- `CLOUDFLARE_API_TOKEN` (existing)
- `CLOUDFLARE_ACCOUNT_ID` (existing)
- `DOCKERHUB_USERNAME`
- `DOCKERHUB_TOKEN`
- `AWS_ROLE_ARN` (`arn:aws:iam::<ACCOUNT_ID>:role/NexoraGitHubDeployRole`)

### Variables
- `CF_PAGES_PROJECT_NAME=nexora-ai-assistant` (existing)
- `VITE_API_BASE_URL=https://nexora-ai-assistant.duckdns.org` (existing)
- `AWS_REGION` (e.g., `us-east-1` or `ap-south-1`)
- `AWS_EC2_INSTANCE_ID` (e.g., `i-0xxxxxxxxxxxx`)

Remove obsolete `OCI_HOST`, `OCI_USER`, and `OCI_SSH_KEY` secrets only after the AWS deployment is verified.

---

## 7. Running a Deployment

1. Merge `feat/cloud-migration` into `main`.
2. In GitHub -> **Actions** -> **Deploy Cloud (Manually Gated)** -> **Run workflow**:
   - Branch: `main`
   - `confirm_deploy`: `APPROVE_CLOUD_DEPLOY`
   - `target_environment`: `cloud-production`
3. Before any destructive Flyway migration, take a verified encrypted backup:
   ```bash
   DATABASE_URL="<neon-uri>" AGE_PUBLIC_KEY="<age1...>" ./scripts/backup-db-encrypted.sh
   ```
   Ensure all new Flyway migrations (`V5+`) are backward-compatible (additive columns/tables first) so automated rollback to the previous container image remains safe.

---

## 8. Rollback & Recovery Procedures

- **Automated Backend Rollback**: `scripts/deploy-aws.sh` automatically restores the previous `IMAGE_TAG` and restarts `compose.cloud.yaml` if container health checks or HTTPS checks fail (for existing deployments). First-time deployment failures stop the failed containers and exit `1`.
- **Manual Backend Rollback**:
  ```bash
  export IMAGE_TAG=<previous-commit-sha>
  cd /opt/nexora-ai
  docker compose --env-file .env.cloud -f compose.cloud.yaml up -d
  ```
- **Frontend Rollback**: In Cloudflare Dashboard -> **Workers & Pages** -> `nexora-ai-assistant` -> **Deployments**, click **Rollback to this deployment** on the last known good release.
- **Database Recovery**: Use Neon Point-in-Time Restore / Branching, or restore from an encrypted `age` backup via `scripts/restore-db-verified.sh`.

---

## 9. Resource Cleanup (Avoid Unexpected Charges)

If tearing down the environment:
1. Terminate the EC2 instance (`t3.small`).
2. Verify the 20 GB EBS volume is deleted.
3. **Release the Elastic IP** (unattached Elastic IPs still incur $0.005/hr).
4. Delete unused snapshots/AMIs if created.
