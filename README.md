# LearnHub LMS - End-to-End DevOps Semester Project

LearnHub is a 3-tier Learning Management System (React 18 + Vite frontend, Node.js 22 + Express API,
PostgreSQL 16 database) delivered with a complete DevOps lifecycle: Docker, GitHub + GitHub Actions CI/CD,
Kubernetes (minikube + Kustomize), Terraform on AWS, Ansible + Ansible Vault, Prometheus + Grafana, SonarQube
Cloud, Trivy, gitleaks and Selenium (Python + pytest + Page Objects).

> **Live demo (EC2):** application <http://47.130.201.31:30080> - API is served through the same origin
> (`/api`), so the browser only needs one URL. Grafana and Prometheus are restricted to the owner's public
> IP by the AWS security group.

---

## 1. Architecture

```mermaid
flowchart LR
  subgraph Dev["Developer / GitHub"]
    DEV[git push / PR to main or dev]
    GH[(GitHub repo<br/>Haseeb044/lms-devops)]
    GHA[GitHub Actions<br/>lint - tests - Sonar - Trivy - build - push]
    DH[(Docker Hub<br/>learnhub-backend:sha<br/>learnhub-frontend:sha)]
    DEV --> GH --> GHA
    GHA -->|main only| DH
  end

  subgraph AWS["AWS ap-southeast-1 (dedicated VPC 10.20.0.0/16)"]
    subgraph PUB["Public subnet 10.20.1.0/24"]
      EIP[Elastic IP 47.130.201.31]
      SG["Security Group<br/>22, 30080 public<br/>30030, 30090 admin IP only<br/>5432 never exposed"]
      subgraph EC2["EC2 m7i-flex.large (t3.large default in tf) - Ubuntu 24.04<br/>Docker (systemd cgroup) + minikube (single node)"]
        PF["systemd kubectl port-forward<br/>30080 frontend / 30030 Grafana / 30090 Prometheus"]
        subgraph NS["namespace: learnhub"]
          FE[frontend Deployment<br/>nginx non-root :8080 - NodePort 30080]
          BE[backend Deployment<br/>Express :3000 - ClusterIP only]
          DB[(PostgreSQL 16<br/>Deployment + PVC 2Gi<br/>Service db:5432 ClusterIP)]
          SM[ServiceMonitor learnhub-backend]
          FE -->|/api proxy| BE
          BE --> DB
        end
        subgraph MON["namespace: monitoring"]
          PROM[Prometheus<br/>NodePort 30090]
          GRAF[Grafana<br/>NodePort 30030]
          KSM[kube-state-metrics / node-exporter / operator]
          PROM --> GRAF
        end
        SM --> PROM
        PF --> FE
        PF --> GRAF
        PF --> PROM
      end
    end
    EIP --> SG --> EC2
  end

  GHA -->|"SSH (pinned host key): kubectl set image + rollout status"| EC2
  GHA -->|Selenium E2E on main| EIP
  GHA -->|"SonarQube Cloud + Trivy + gitleaks"| SONAR[(SonarQube Cloud<br/>org haseeb044)]
  PROM -.->|scrape /metrics in-cluster| BE
  U[Browser / Selenium] -->|HTTP :30080| EIP
  A[Admin browser] -->|":30030 / :30090 from admin IP"| EIP
  DOCKERHUB[(Docker Hub)] -.->|kubelet pull by commit SHA| EC2
```

### Request flow (single origin)
1. Browser → `http://47.130.201.31:30080` → host port-forward → `frontend` Service (NodePort 30080) →
   nginx (non-root, port 8080) serving the React SPA.
2. SPA calls `/api/...` on the same origin → nginx `proxy_pass http://backend:3000` → backend Service
   (`ClusterIP`) → Express pods → PostgreSQL Service `db:5432` (`ClusterIP`) → PVC.
3. `/metrics` is only on the backend port 3000 in-cluster. nginx returns `404` for `/metrics` and
   `/api/metrics`, so Prometheus (via the `learnhub-backend` ServiceMonitor) is the only consumer.

### Repository layout
| Path | Contents |
| --- | --- |
| `frontend/` | React 18 + Vite SPA, nginx config, multi-stage Dockerfile, Vitest tests (66) |
| `backend/` | Express API, Zod validation, JWT/bcrypt/RBAC, prom-client metrics, Node test runner tests (28) |
| `db/init/001_schema.sql` | Idempotent PostgreSQL 16 schema (UUID keys, FK cascades, unique constraints, indexes) |
| `docker-compose.yml`, `.env.example` | Local 3-tier stack (db, backend, seed, frontend) |
| `k8s/base`, `k8s/overlays/minikube` | Kustomize base + minikube overlay, hardened pods, probes, limits |
| `tests` / `selenium-tests/` | Python + pytest + Selenium Page Object E2E suite (14 tests) |
| `terraform/` | AWS VPC, subnet, IGW/RT, SG, key pair, EC2, EIP, outputs |
| `ansible/` | Roles: common, docker, kubectl, minikube, helm, app, monitoring; Vault-encrypted secrets |
| `monitoring/` | kube-prometheus-stack values, ServiceMonitor, Grafana dashboard JSON |
| `.github/workflows/ci.yml` | Full CI/CD pipeline |
| `docs/SECURITY.md` | DevSecOps scan results and accepted risks register |
| `scripts/minikube-local.sh` | One-command local minikube deployment |

---

## 2. Demo accounts and where secrets live

| Role | Email | Password location |
| --- | --- | --- |
| Admin | `admin@learnhub.local` | `.secrets/demo-credentials.txt` (gitignored) + Ansible Vault + GitHub Secrets |
| Teacher | `teacher@learnhub.local` | same as above |
| Student | `student@learnhub.local` | same as above |
| Grafana admin | `admin` | `.secrets/grafana_admin_password.txt` + `.secrets/demo-credentials.txt` |

No password is stored in git. The encrypted Ansible Vault (`ansible/group_vars/all/vault.yml`) is protected by
`.secrets/vault_pass.txt` (read through `.secrets/vault_pass.sh`).

---

## 3. Stage-by-stage runbook

All commands are run from the repository root (`/mnt/e/Haseeb_DevOps_Project` in WSL, or
`E:\Haseeb_DevOps_Project` on Windows). **Quote all paths.**

### Stage 0 - Secrets check
- `.secrets/secrets.env` (435 bytes, 11 non-empty CRLF lines) holds 11/11 required keys.
- Validated: GitHub (`gh auth`, username match), Docker Hub (`docker login --password-stdin`),
  SonarQube Cloud (org visible via API), AWS (`sts get-caller-identity`, region `ap-southeast-1`).
- Check ignore rules: `git check-ignore -v ".secrets/secrets.env"` -> `.gitignore:2:.secrets/`.

### Stage 1 - Application (React + Express + PostgreSQL)
```bash
# backend
cd backend && npm ci && npm run lint && npm test && npm run test:coverage
# frontend
cd ../frontend && npm ci && npm run lint && npm run test:coverage && npm run build
# API smoke through nginx (compose stack, 100+ assertions):
bash scripts/api-smoke.sh http://localhost:8080 http://127.0.0.1:3000/metrics
# API smoke against the EC2 NodePort:
bash scripts/api-smoke.sh http://47.130.201.31:30080
```
- API: `POST /api/auth/register` (always STUDENT, strict schema), `POST /api/auth/login` (JWT `2h`,
  rate limited), `/api/auth/me`, `/api/profile`, `/api/profile/password`, `/api/courses` (public catalog,
  search, categories, CRUD with ownership), `/api/courses/:id/lessons`, `/api/enrollments`,
  `/api/enrollments/me`, `/api/enrollments/me/:courseId`, `/api/enrollments/:id/lessons/:lid/complete`,
  `/api/enrollments/:id/grade`, `/api/grades/me`, `/api/users` (admin), `/api/admin/stats`,
  `/api/admin/courses`, `/health`, `/health/ready`, `/metrics`.
- Metrics: `http_requests_total`, `http_request_duration_seconds`, `logins_total{status}`,
  `enrollments_total` + default Node metrics.
- Unit tests: backend **28** (node:test + in-memory `pg` fake pool), frontend **66** (Vitest + Testing Library).
- Headless-Chrome verification: the 14 Selenium E2E tests (Stage 9) were run against the Compose stack.

### Stage 2 - Docker Compose
```bash
cp .env.example .env             # fill in real values (never commit)
docker compose up -d --build     # db, backend, seed (one-shot), frontend
docker compose ps                # all services healthy
curl -s http://localhost:8080/api/courses | jq '.courses | length'   # 3 seeded courses
curl -s http://localhost:8080/metrics -o /dev/null -w '%{http_code}\n'   # 404 (not proxied)
```
- Verified: healthy containers, 100+ API smoke checks through nginx (scripts/api-smoke.sh), `/metrics` not proxied,
  data persists across `docker compose down && docker compose up -d` (same `learnhub_pgdata` volume).
- Images: multi-stage, non-root (`node` uid 1000, nginx uid 101), `.dockerignore` in both contexts.

### Stage 3 - Git + GitHub
```bash
git init -b main
git check-ignore -v ".secrets/secrets.env"
gitleaks protect --staged --redact      # before every commit
git ls-files | grep -Ei "secret|\.env|\.pem|tfstate"   # only .env.example
gitleaks git . --redact                 # no leaks in history
git push -u origin main && git push -u origin dev
```
- Repo: <https://github.com/Haseeb044/lms-devops> (public) with `main` and `dev`.
- Commits are grouped per stage (hygiene, db, backend, frontend, e2e, docker, k8s, terraform, devops, fixes, ci).

### Stage 4 - Kubernetes (Kustomize + minikube)
```bash
# Local single-node minikube (WSL2):
bash scripts/minikube-local.sh
# Renders: kubectl kustomize --load-restrictor LoadRestrictionsNone k8s/overlays/minikube
```
- Namespace `learnhub`: PostgreSQL Deployment (Recreate strategy, PVC 2Gi, init ConfigMap generated from
  `db/init/001_schema.sql`) + ClusterIP Service `db`; backend Deployment (envFrom Secret, probes, limits,
  read-only rootfs) + ClusterIP Service `backend`; frontend Deployment (nginx non-root) + NodePort Service
  `frontend` (30080).
- Secrets (`learnhub-db-secret`, `learnhub-backend-secret`) are created at deploy time only.
- Verified on local minikube (Kubernetes v1.37.0, minikube v1.39.0): 3/3 pods Running, PVC `Bound`,
  96/96 API smoke checks via `http://$(minikube ip):30080`, `/metrics` = 404 on NodePort, data survived
  deleting the PostgreSQL pod (courses count unchanged, marker course still present). The `pg` pool
  `error` listener keeps the backend at 0 restarts while PostgreSQL restarts.

### Stage 5 - Terraform (AWS)
```bash
cd terraform
terraform fmt -check
terraform init
terraform validate
terraform plan
terraform apply          # 10 resources
terraform output
```
- Resources: VPC `10.20.0.0/16`, public subnet `10.20.1.0/24` (`map_public_ip_on_launch = false`), IGW,
  route table + association, SG (`22` from `ssh_allowed_cidr`, `30080` from `0.0.0.0/0`, `30030`/`30090`
  only from `my_ip_cidr`), key pair from `.secrets/learnhub-ec2.pub`, EC2 with IMDSv2 required, 30 GB gp3
  encrypted root volume, Elastic IP + association. All resources tagged `Project=LearnHub`.
- **Instance type note:** the AWS account is on a Free Tier plan and rejects `t3.large`
  (`InvalidParameterCombination: not eligible for Free Tier`). The configurable `instance_type` defaults to
  `t3.large`; `terraform.tfvars` uses `m7i-flex.large` (also 2 vCPU / 8 GiB, free-tier eligible).
- Outputs: `public_ip = 47.130.201.31`, `app_url = http://47.130.201.31:30080`, `grafana_url`,
  `prometheus_url`, `ssh_command`, `instance_id`, `vpc_id`, `security_group_id`, `ami_id`, `key_name`.

**Cost estimate (ap-southeast-1 on-demand list prices, 730 h/month):**
| Item | Rate | Monthly |
| --- | --- | --- |
| EC2 `m7i-flex.large` (deployed) | $0.1197/h (AWS pricing feed) | $87.38 |
| EC2 `t3.large` (default variable, blocked by Free Tier plan) | $0.1056/h | $77.09 |
| EBS gp3 30 GB encrypted (estimate) | ~$0.096/GB-month | ~$2.88 |
| Public IPv4 on Elastic IP | $0.005/h | $3.65 |
| Data transfer out | first 100 GB/month free | ~$0 |
| **Total (deployed)** | **~$0.125/h** | **~$93.9/month** |

Free Tier plan credits may offset eligible instance hours - check the AWS Billing console.

**Destroy command (exact):**
```bash
cd terraform && terraform destroy -auto-approve
```

### Stage 6 - Ansible (EC2 configuration + deployment)
```bash
bash ansible/scripts/generate-inventory.sh          # from terraform state (public_ip)
bash ansible/run-playbook.sh --diff                 # sets ANSIBLE_CONFIG (world-writable /mnt/e mount)
# or: cd ansible && ANSIBLE_CONFIG="$PWD/ansible.cfg" ansible-playbook playbook.yml --diff
```
Roles: `common` (packages, modules, sysctl, hostname), `docker` (pinned Docker CE 29.9.3 from Docker apt
repo, systemd cgroup driver verified, ubuntu in docker group), `kubectl` (v1.37.4, checksum), `minikube`
(v1.39.0, checksum, docker driver, 2 CPU / 5120 MB / 18 GB), `helm` (v3.22.2, checksum), `app`
(git clone/update, build images only when the git revision marker changes, `minikube image load`,
Vault-backed Secrets, Kustomize apply, schema re-apply, idempotent seed, systemd port-forward for 30080),
`monitoring` (Grafana secret, pinned kube-prometheus-stack 96.5.0, ServiceMonitor, dashboard ConfigMap,
port-forwards for 30030/30090).
- Secrets are stored in `ansible/group_vars/all/vault.yml` (AES256 Vault, `no_log: true` on secret tasks).
- minikube's docker driver keeps NodePorts inside the minikube container network, so small systemd-managed
  `kubectl port-forward` units expose 30080/30030/30090 on the EC2 host (SG controls access).
- **Idempotency:** final run on the same commit: `ok=61 changed=0 failed=0 skipped=8` (a previous run
  applied only pending changes `changed=6`). The second consecutive run reports no real changes.
- Verified via EC2 NodePort: `http://47.130.201.31:30080` - 96/96 API smoke checks; `/metrics` = 404.

### Stage 7 - Monitoring (Prometheus + Grafana)
- `kube-prometheus-stack` chart **96.5.0** (Helm) in namespace `monitoring`; values in
  `monitoring/values.yaml` (Grafana NodePort 30030, Prometheus NodePort 30090, Alertmanager disabled,
  control-plane targets disabled for minikube, right-sized resources).
- Grafana admin secret `learnhub-grafana-secret` created from Ansible Vault.
- `monitoring/servicemonitor.yaml` scrapes `learnhub/backend:3000/metrics` every 15 s.
- Dashboard **LearnHub LMS Overview** (uid `learnhub-overview`, 8 panels): backend CPU, backend memory,
  HTTP request rate (+ top routes), 5xx error rate, 4xx rate, logins by status (5m), enrollments over time,
  request duration p50/p95.
- Verified through APIs on EC2: 12/12 Prometheus targets `up` including
  `serviceMonitor/learnhub/learnhub-backend/0`; queries for `http_requests_total`,
  `http_request_duration_seconds_bucket`, `logins_total{status=success|failure}`, `enrollments_total`,
  `container_cpu_usage_seconds_total`, `container_memory_working_set_bytes` all return data; Grafana
  `/api/health` ok, dashboard search/load returns 8 panels, datasource uid `prometheus`.

### Stage 8 - DevSecOps (SonarQube Cloud + Trivy)
```bash
# coverage (backend lcov + frontend lcov) then SonarQube Cloud
# CI does this automatically; locally:
#   npm run test:coverage in backend/ and frontend/, normalise lcov SF paths, then
SONAR_TOKEN=... sonar-scanner -Dsonar.projectKey="$SONAR_PROJECT_KEY"
# Trivy
trivy image --severity HIGH,CRITICAL --ignore-unfixed --ignorefile .trivyignore learnhub-backend:local
trivy image --severity HIGH,CRITICAL --ignore-unfixed --ignorefile .trivyignore learnhub-frontend:local
trivy config --severity HIGH,CRITICAL --ignorefile .trivyignore terraform
trivy config --severity HIGH,CRITICAL --ignorefile .trivyignore k8s
trivy config --severity HIGH,CRITICAL --ignorefile .trivyignore backend/Dockerfile frontend/Dockerfile
```
- SonarQube Cloud: organization `haseeb044`, project key from `SONAR_PROJECT_KEY` (project page:
  <https://sonarcloud.io/organizations/haseeb044/projects>). **Quality gate: OK** (new-code coverage 100 %,
  overall coverage 96.6 %, 0 bugs, 0 vulnerabilities, 0 code smells, 0 hotspots). Three issues found on the
  first scan were fixed (floating promise in `Landing.jsx`, two super-linear regexes).
- Trivy: backend image 18 fixable HIGH/CRITICAL -> **0** after `apt-get upgrade`, removing the bundled npm
  CLI, and upgrading `express` to 4.22.3 (body-parser 1.20.9, path-to-regexp 0.1.13); frontend image
  30 (1 CRITICAL) -> **0** after `apk upgrade --no-cache`. Config scan: fixed `AWS-0164`, accepted
  `AWS-0104` and `AWS-0107` in `.trivyignore`. Full details and the accepted-risk register are in
  [`docs/SECURITY.md`](docs/SECURITY.md).

### Stage 9 - Selenium E2E (Python + pytest + Page Objects)
```bash
pip install -r selenium-tests/requirements.txt
# Compose target (dev/PR in CI):
docker run -d --name selenium --network learnhub-net -p 4444:4444 --shm-size=1g selenium/standalone-chrome:158.0-20261212
cd selenium-tests
BASE_URL=http://frontend:8080 SELENIUM_REMOTE_URL=http://localhost:4444 pytest -v
# EC2 target (main in CI):
BASE_URL=http://47.130.201.31:30080 SELENIUM_REMOTE_URL=http://localhost:4444 pytest -v
```
- Page objects in `selenium-tests/pages/` (`LandingPage`, `LoginPage`, `SignupPage`, `CatalogPage`,
  `CourseDetailPage`, `LearnPage`, `StudentDashboardPage`, `MyCoursesPage`, `GradesPage`, `ProfilePage`,
  `TeacherDashboardPage`, `NewCoursePage`, `ManageCoursePage`, `AdminDashboardPage`, `AdminUsersPage`,
  `AdminCoursesPage`). Tests in `selenium-tests/tests/` (14 tests) use unique emails per run and stable
  `data-testid` attributes.
- Coverage: landing, signup, duplicate email, login, bad login, logout, catalog search/category filter,
  course detail, enroll, My Courses, lesson complete, role-based redirects (student blocked from
  admin/teacher), teacher creates course + lesson, teacher grades student, student sees grade, profile
  update + password change + re-login, admin dashboard/users/courses.
- Verified: **14 passed** against Compose (locally and in GitHub Actions on `dev`) and against EC2 (main).

### Stage 10 - CI/CD (GitHub Actions)
Pipeline `.github/workflows/ci.yml` triggers on push to `main`/`dev`, pull requests and manual dispatch,
with `concurrency` (cancel in progress per ref) and `permissions: contents: read`.

| Job | Runs on | What it does |
| --- | --- | --- |
| `build-test` | all | gitleaks secret scan, npm ci, ESLint, unit tests with coverage, backend integration smoke against a PostgreSQL 16 service, frontend build, uploads lcov artifacts |
| `sonarqube` | main push | downloads coverage, runs pinned SonarScanner CLI 8.5.0.16571, enforces quality gate via API |
| `docker-build` | all (needs build-test + sonar gate passed/skipped) | Buildx builds tagged with commit SHA, Trivy image scans (backend/frontend), Trivy config scans (terraform, k8s, Dockerfiles), Docker Hub login + push **main only** |
| `deploy` | main push | SSH to EC2 with pinned host key (`StrictHostKeyChecking=yes`), `kubectl set image ...:<SHA>`, `rollout status`, asserts running image tag == commit SHA, checks `/healthz` |
| `selenium-compose` | dev + PRs | Compose stack with secrets from GitHub Secrets, Selenium container, pytest |
| `selenium-ec2` | main push | Selenium container on runner, pytest against `http://<EC2_HOST>:30080` |

- All 13 secrets (`SONAR_TOKEN`, `SONAR_PROJECT_KEY`, `DOCKERHUB_USERNAME`, `DOCKERHUB_TOKEN`,
  `POSTGRES_PASSWORD`, `JWT_SECRET`, `SEED_ADMIN_PASSWORD`, `SEED_TEACHER_PASSWORD`,
  `SEED_STUDENT_PASSWORD`, `EC2_HOST`, `EC2_USER`, `EC2_SSH_KEY`, `EC2_KNOWN_HOSTS`) were set with
  `gh secret set`.
- GitHub Actions page: <https://github.com/Haseeb044/lms-devops/actions>.
- SonarQube Cloud free plan only exposes the main branch, so the `sonarqube` job runs on `main`; `dev`
  runs are green with build-test, Trivy and Selenium-Compose.

### Stage 11 - Documentation
This README + `docs/SECURITY.md`. Screenshot placeholders are in section 7.

---

## 4. Security trade-offs

| Topic | Decision | Trade-off / mitigation |
| --- | --- | --- |
| Public SSH (22) | `0.0.0.0/0` because GitHub-hosted runners have dynamic IPs | Key-only ed25519 auth, no passwords, IMDSv2 required, host key pinned in the workflow, SSH key removed after deploy. For production: self-hosted runners with fixed IPs, EC2 Instance Connect Endpoint or SSM Session Manager. |
| HTTP only | No domain name is available for TLS (Let's Encrypt needs a DNS name) | Everything is same-origin; JWT expires in 2 h; Grafana/Prometheus restricted to the admin IP. For production: Route 53 + ACM + Ingress TLS + HSTS + Secure cookies. |
| Egress 0.0.0.0/0 | Host must pull images/charts/packages | Ingress tightly restricted; future: VPC endpoints + NAT with allow-list. |
| Unfixed base-image CVEs | 10 HIGH/CRITICAL in Debian packages with no upstream fix | Non-root, read-only rootfs, dropped capabilities, rebuilt regularly (`docs/SECURITY.md` AR-1). |
| minikube port-forwards | Docker-driver NodePorts live inside the minikube container | systemd units run `kubectl port-forward --address 0.0.0.0`; `Restart=always` reconnects after rollouts; SG is the access control. |
| Secrets on disk | `.env`, Vault password, SSH key live in `.secrets/` (gitignored) | Verified with `git check-ignore` and gitleaks; production would use AWS Secrets Manager/SSM. |

---

## 5. Teardown

```bash
# 1) Local Compose stack + volumes
cd /mnt/e/Haseeb_DevOps_Project && docker compose down -v

# 2) Local minikube (if used)
minikube delete

# 3) AWS infrastructure (EC2, EIP, SG, key pair, VPC, subnet, IGW, route table)
cd terraform && terraform destroy -auto-approve

# 4) Optional: remove the Elastic IP if it was created outside Terraform
aws ec2 release-address --region ap-southeast-1 --allocation-id <allocation-id>
```
Keep the AWS resources only while testing: the deployed `m7i-flex.large` costs about **$0.125/hour**
(≈ $93.9/month) plus negligible data transfer.

---

## 6. Multi-node minikube option (documented, not the default)

The manifests are node-agnostic (no `nodeName`/hostPath). To run a multi-node cluster:

```bash
minikube delete
minikube start --driver=docker --nodes 3 --cpus 2 --memory 3072mb --disk-size 20g
kubectl get nodes           # 1 control-plane + 2 workers
bash scripts/minikube-local.sh   # re-applies manifests, loads images on every node (minikube image load handles all nodes)
```
Considerations:
- Each node is a Docker container; give the EC2 host more RAM (e.g. `m7i-flex.xlarge`, 16 GiB) because
  kube-prometheus-stack plus the app needs ~3-4 GiB on top of the node overhead.
- `minikube image load` loads the locally built images into every node.
- The PostgreSQL PVC is `ReadWriteOnce` and stays bound to one node's `standard` provisioner.
- Prometheus discovers the new nodes automatically through the kubelet ServiceMonitor; the single-node
  limits in `monitoring/values.yaml` still apply.
- Only the single-node configuration was deployed and verified end-to-end for this project (`--nodes 1`, the default).

---

## 7. Screenshots (placeholders - capture from the running app)

| Screenshot | Placeholder |
| --- | --- |
| Landing page | `![Landing page](docs/screenshots/01-landing.png)` |
| Catalog with search & filter | `![Catalog](docs/screenshots/02-catalog.png)` |
| Student dashboard | `![Student dashboard](docs/screenshots/03-student-dashboard.png)` |
| Course content + mark complete | `![Course content](docs/screenshots/04-learn.png)` |
| Teacher manage course + grades | `![Teacher manage](docs/screenshots/05-teacher-manage.png)` |
| Admin dashboard | `![Admin dashboard](docs/screenshots/06-admin-dashboard.png)` |
| Compose containers healthy | `![Docker compose](docs/screenshots/07-docker-compose-ps.png)` |
| minikube pods / PVC | `![kubectl](docs/screenshots/08-kubectl-get-pods.png)` |
| Terraform apply outputs | `![terraform](docs/screenshots/09-terraform-output.png)` |
| Ansible idempotency recap | `![ansible](docs/screenshots/10-ansible-recap.png)` |
| Prometheus targets | `![prometheus targets](docs/screenshots/11-prometheus-targets.png)` |
| Grafana LearnHub dashboard | `![grafana dashboard](docs/screenshots/12-grafana-dashboard.png)` |
| SonarQube Cloud quality gate | `![sonar](docs/screenshots/13-sonar-quality-gate.png)` |
| Trivy scan results | `![trivy](docs/screenshots/14-trivy.png)` |
| Selenium pytest run | `![selenium](docs/screenshots/15-selenium-pytest.png)` |
| GitHub Actions green pipeline | `![actions](docs/screenshots/16-github-actions.png)` |

---

## 8. Viva Q&A

**Q1. Why each tool?**
- **Git + GitHub** - version control, review flow (`dev` → `main`) and a single source of truth for app, IaC and pipeline.
- **Docker / Compose** - identical runtime for dev, CI and cluster; multi-stage builds keep images small; Compose gives a one-command local 3-tier stack.
- **GitHub Actions** - native CI/CD attached to the repo: lint, tests with PostgreSQL service, Sonar, Trivy, image push, SSH deploy, Selenium.
- **Kubernetes + minikube + Kustomize** - declarative orchestration (self-healing probes, PVC, secrets, ServiceMonitor) with a lightweight single-node cluster on the EC2 host; Kustomize overlays avoid manifest duplication.
- **Terraform** - reproducible AWS infrastructure (VPC, SG, EC2, EIP) with state, plan/apply and tags.
- **Ansible + Vault** - idempotent host configuration and deployment (Docker, kubectl, minikube, Helm, app, monitoring) with encrypted secrets.
- **Helm + kube-prometheus-stack** - industry-standard monitoring stack with a pinned chart version.
- **Prometheus + Grafana** - metrics collection (`/metrics`), custom business metrics and dashboards for CPU, memory, request rate, 4xx/5xx, logins and enrollments.
- **SonarQube Cloud** - static analysis + coverage quality gate.
- **Trivy + gitleaks** - shift-left vulnerability scanning (images + IaC) and secret scanning.
- **Selenium (pytest + Page Objects)** - real browser E2E tests that validate the user journeys against both Compose and EC2.

**Q2. How does data flow through the pipeline?**
`git push` → GitHub Actions → (gitleaks → npm ci → ESLint → unit tests with PostgreSQL service → coverage artifacts)
→ SonarQube Cloud scan + quality gate → Docker Buildx images tagged with the commit SHA → Trivy image + config
scans → (main only) Docker Hub push → SSH to EC2 with pinned host key → `kubectl set image deployment/...:<SHA>`
→ rolling update (maxUnavailable 0, readiness probes) → `rollout status` + tag assertion → Selenium E2E against
the EC2 NodePort; on `dev`/PRs Selenium runs against the Compose stack instead. In the cluster, browser →
nginx (port 8080) → `/api` proxy → Express Service → PostgreSQL Service → PVC; Prometheus scrapes the backend
ServiceMonitor and Grafana visualises it.

**Q3. How is security enforced in the API?**
JWT with 2 h expiry, bcrypt hashes, strict Zod schemas (role is never accepted from the client), parameterised
SQL, `requireRole` + ownership checks on every mutation/read of private data, active-user re-check on every
request, rate limiting on login/register, helmet headers, and 404 for `/metrics` at the public proxy.

**Q4. Why is PostgreSQL never exposed and how is `/metrics` protected?**
PostgreSQL is a `ClusterIP` Service (`db:5432`) reachable only from backend pods, and the security group never
opens 5432. `/metrics` is served on the backend's in-cluster port 3000; nginx proxies only `/api/` and returns
404 for `/metrics` and `/api/metrics`. Prometheus scrapes it in-cluster through the `learnhub-backend`
ServiceMonitor.

**Q5. How do you prove data persistence?**
Compose: `docker compose down` and `up -d` keeps the named volume `learnhub_pgdata`, so courses/users remain.
Kubernetes: the PostgreSQL PVC (`postgres-data`, 2 GiB) survives deleting the pod; after `kubectl delete pod -l app=db`
the new pod re-attaches the same PVC and the API still returns the same courses. The backend keeps running
(0 restarts) because the `pg` pool logs idle-client errors instead of crashing.

**Q6. How is Ansible idempotent?**
Every task uses idempotent modules (`apt`, `copy`, `template`, `systemd`, `get_url` with checksums, `git`)
or explicit guards: the app role builds/loads images only when the deployed git revision marker differs from
the checkout, `kubectl apply` reports `unchanged`, the schema is `IF NOT EXISTS`, seeding is upsert-based, and
Helm is only upgraded when the installed chart version differs. Re-running the playbook shows `changed=0`.

**Q7. How is zero-downtime rollout achieved and how do you roll back?**
Deployments use RollingUpdate with `maxUnavailable: 0` and readiness probes (`/health/ready`, `/healthz`).
The CI deploy job waits for `rollout status` and checks that the running image tag equals the commit SHA.
Rollback: `kubectl -n learnhub rollout undo deployment/backend` (or re-run the pipeline from a previous commit;
images are immutable per SHA).

**Q8. Why `m7i-flex.large` instead of `t3.large`?**
The AWS account is on the Free Tier plan, which only allows free-tier-eligible instance types; `t3.large` is
rejected by `RunInstances`. `instance_type` stays configurable (default `t3.large`); the deployment uses
`m7i-flex.large` (2 vCPU / 8 GiB, free-tier eligible).

**Q9. What did SonarQube and Trivy find and what did you do?**
Sonar: 1 bug (floating promise) and 2 regex code smells - fixed; final quality gate OK with 96.6 % coverage.
Trivy images: 18 + 30 fixable HIGH/CRITICAL findings (old base packages, npm CLI inside the Node image, old
express deps) - fixed by patching packages at build time, removing npm from the runtime image, and upgrading
express; final fixable count 0. Config: fixed subnet public-IP auto-assignment; accepted unrestricted egress and
public SSH with documented mitigations and expiry dates in `.trivyignore` and `docs/SECURITY.md`.

**Q10. What would you improve for production?**
Domain + TLS (ACM/Let's Encrypt + Ingress), private subnets + NAT, restrict SSH (SSM/Instance Connect or
self-hosted runners), external managed PostgreSQL (RDS) with backups, HPA + PodDisruptionBudgets, Alertmanager
with alert rules, image signing (cosign) and SBOM, SonarQube paid plan for branch/PR analysis, and GitHub OIDC
to AWS instead of long-lived keys.

---

## 9. Useful commands

```bash
# App / compose
docker compose ps
docker compose logs -f backend
curl -s http://localhost:8080/api/courses | jq '.courses | length'

# Kubernetes (on EC2: KUBECONFIG=/home/ubuntu/.kube/config)
kubectl -n learnhub get pods,pvc,svc
kubectl -n learnhub logs deploy/backend --tail=50
kubectl -n monitoring get pods
kubectl -n learnhub get servicemonitor

# Terraform
cd terraform && terraform output && terraform validate

# Ansible
bash ansible/scripts/generate-inventory.sh
bash ansible/run-playbook.sh --diff

# Monitoring (from admin IP)
curl -s http://47.130.201.31:30090/api/v1/targets | jq '.data.activeTargets[] | {job: .labels.job, health}'
curl -s -u admin:<grafana-password> http://47.130.201.31:30030/api/search?query=LearnHub

# Selenium
cd selenium-tests && pytest -v

# CI
gh run list --repo Haseeb044/lms-devops
gh run watch --repo Haseeb044/lms-devops
```
