# LearnHub - Security & DevSecOps Notes

This document records the security controls implemented in the project, the DevSecOps scan results
(SonarQube Cloud, Trivy) and every accepted risk.

## 1. Security controls implemented

### Application (backend)
- **Authentication**: JWT (HS256) signed with a 64+ character secret, **2-hour expiry** (`JWT_EXPIRES_IN=2h`
  is enforced by `assertConfig`), passwords hashed with **bcrypt** (cost 10).
- **Authorisation**: `authenticate` + `requireRole(...)` middleware on every protected route and explicit
  **ownership checks** (teachers can only modify their own courses/lessons and grade students in their own
  courses; students can only read/modify their own enrollments and progress; admins can manage everything).
- **Signup hardening**: `POST /api/auth/register` uses a strict Zod schema; the role is hard-coded to
  `'student'` and any client-supplied `role` field is rejected with `400 VALIDATION_ERROR`.
- **Input validation**: all request bodies, params and query strings are validated with Zod; uploaded/extra
  fields are rejected (`.strict()`).
- **SQL injection**: every query uses parameterised statements (`$1`, `$2`, ...) through `pg`.
- **Rate limiting**: `express-rate-limit` on `/api/auth/login` (failed attempts only) and
  `/api/auth/register` (15-minute windows, configurable via env).
- **Security headers**: `helmet()` on every response plus nginx security headers (`X-Content-Type-Options`,
  `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`).
- **Deactivated users**: tokens are re-validated against the database on every request, so deactivating a
  user immediately invalidates their session and blocks login.
- **Metrics isolation**: `/metrics` is served by the backend on the in-cluster port only. nginx proxies only
  `/api/` and returns `404` for `/metrics` and `/api/metrics`; in Kubernetes the backend Service is
  `ClusterIP` so `/metrics` is never reachable through the public NodePort (`30080`).
- **Error handling**: generic error messages for unexpected failures; no stack traces or SQL details leak.
- **Rate-limit & DB resilience**: the `pg` pool has an `error` listener so a PostgreSQL restart does not
  crash the API process (verified by deleting the Postgres pod).

### Containers
- Multi-stage Dockerfiles; runtime images contain only production dependencies.
- **Non-root** users: backend runs as `node` (uid 1000), frontend as nginx `101`.
- Kubernetes: `runAsNonRoot`, `allowPrivilegeEscalation: false`, `capabilities.drop: [ALL]`,
  `readOnlyRootFilesystem: true`, `seccompProfile: RuntimeDefault`, resource requests/limits, readiness and
  liveness probes, `revisionHistoryLimit: 3`.
- Pinned base images (`node:22.24.0-bookworm-slim`, `node:22.24.0-alpine3.25`,
  `nginxinc/nginx-unprivileged:1.31-alpine3.24`, `postgres:16.6-alpine`, `selenium/standalone-chrome:158.0-20261212`).
- Runtime images are patched at build time (`apt-get upgrade`, `apk upgrade`) and the backend image removes
  the npm CLI bundled with Node (unused at runtime).

### Infrastructure & configuration
- Dedicated VPC + public subnet, Internet Gateway, route table; security group ingress:
  - `22` (SSH) from `0.0.0.0/0` (see accepted risk AR-2)
  - `30080` (app) from `0.0.0.0/0`
  - `30030` (Grafana) and `30090` (Prometheus) only from `my_ip_cidr` (admin public IP)
  - PostgreSQL (5432) is **never** exposed; it is a `ClusterIP` Service inside the cluster.
- EC2 **IMDSv2 required** (`http_tokens = "required"`), hop limit 1, IMDSv1 disabled.
- Root EBS volume: **30 GB gp3, encrypted** (KMS `aws/ebs`), deleted on termination.
- Public subnet has `map_public_ip_on_launch = false`; the instance's public address is an **Elastic IP**.
- SSH key pair is created in AWS from the **public key only**; the private key never leaves
  `.secrets/` (gitignored).
- Docker daemon uses the **systemd cgroup driver**; all infrastructure resources tagged `Project=LearnHub`.

### Secrets management
- `.secrets/` (contains `secrets.env`, demo credentials, SSH private key, Ansible Vault password) is
  gitignored, and `.secrets/.gitignore` contains `*`.
- `.env` (Compose), `terraform.tfvars`, Terraform state, Ansible inventory and `selenium-tests/.env` are
  gitignored; only `.env.example`, `terraform.tfvars.example` and an **encrypted** Ansible Vault file
  (`ansible/group_vars/all/vault.yml`) are committed.
- Kubernetes Secrets are created at deploy time by Ansible (from Vault variables, `no_log: true`), never
  committed. `.gitignore` also blocks `k8s/**/secret*.yaml`.
- GitHub Actions secrets are stored with `gh secret set`; workflow files contain no secret values.
- Every push is checked locally with `git ls-files | grep -Ei "secret|\.env|\.pem|tfstate"` (only
  `.env.example` matches) and **gitleaks** (`gitleaks protect --staged` before commits, `gitleaks git` over
  history, and `gitleaks dir` in the CI pipeline).

## 2. SonarQube Cloud results

- Organization: `haseeb044`; project key from `SONAR_PROJECT_KEY` (`lms-devops`, display name "LearnHub LMS");
  scanner: SonarScanner CLI 8.5.0.16571, **only the `lms-devops` project is the official CI-analyzed project**.
- Coverage comes from real unit tests: backend `node --test --experimental-test-coverage` (lcov) and frontend
  Vitest v8 coverage (lcov), merged by SonarQube Cloud.
- Final analysis: **Quality gate: OK** - new code reliability A, security A, maintainability A,
  new-code coverage 100 % (threshold 80 %), new-code duplication 0 % (threshold 3 %), security hotspots
  reviewed 100 %. Overall: 96.6 % coverage, 0 bugs, 0 vulnerabilities, 0 code smells, 0 security hotspots.
- Issues fixed after the first scan:
  | Rule | File | Issue | Fix |
  | --- | --- | --- | --- |
  | javascript:S9383 | `frontend/src/pages/Landing.jsx` | Floating promise in `useEffect` | marked with `void loadFeatured()` |
  | javascript:S8786 | `frontend/src/utils.js` | Super-linear regex in email validation | replaced with dot-separated label regex without nested quantifiers |
  | javascript:S8786 | `backend/src/middleware/metrics.js` | Regex used for trailing-slash trimming | replaced with `endsWith('/')`/`slice` |

- **Duplicate project cleanup (2026-12-18):** SonarCloud also contained a second, auto-created project
  `Haseeb044_lms-devops` (display name "lms-devops") produced by Automatic Analysis. It analyzed the whole
  repository (shell, Ansible, Terraform, GitHub Actions, Dockerfiles) with the default profile, could not
  receive LCOV coverage (so Coverage showed "-") and therefore failed the gate on `new_security_rating`.
  The CI project `lms-devops` is the one that receives coverage (96.6 %) and passes the gate. The duplicate
  project was removed. The findings it raised were nevertheless reviewed and fixed in the repository:
  | Rule | Area | Fix |
  | --- | --- | --- |
  | shell:S7688 | `scripts/*.sh`, `ansible/*.sh` | converted `[ ... ]` tests to bash `[[ ... ]]` |
  | ansible:S2612 | `ansible/roles/*` | file/dir modes tightened to `0640`/`0750`/`0600`/`0700` with explicit `root`/`ubuntu` ownership (no "others" permissions) |
  | docker:S6505, githubactions:S6505 | Dockerfiles, CI | `npm ci --ignore-scripts` (+ explicit `npm rebuild bcrypt` where the prebuilt binary is needed) |
  | githubactions:S7637 | CI | `docker/*` actions pinned to full commit SHAs |
  | githubactions:S6506 | CI | downloads use `curl --proto '=https' --tlsv1.2` |
  | githubactions:S7636 | CI | Docker Hub push reads the username from `env:` instead of expanding a secret inside `run:` |
  | githubactions:S8541/S8544 | CI | `selenium-tests/requirements.txt` is now a universal hashed lock (generated with `uv pip compile --generate-hashes`), installed with `pip install --require-hashes --only-binary :all:` |
  | jssecurity:S8476 | `frontend/src/api.js` | `normalizeApiPath()` allowlists same-origin relative `/api` paths and rejects `..`, `//` and absolute URLs before `fetch()` |
  | shell:S5332, githubactions:S5332 | HTTP health check / local URL echo | reviewed as accepted risk AR-4 (HTTP-only by design); annotated `# NOSONAR` with justification |
  | terraform:S6329 | `terraform/compute.tf` | accepted design: the EC2 host is intentionally internet-facing behind the security group (Elastic IP, `map_public_ip_on_launch = false`, IMDSv2 required, DB never exposed); no code change to avoid replacing the running instance |
- `.sonarcloud.properties` mirrors the CI analysis scope (`frontend/src`, `backend/src`) for Automatic Analysis,
  should it ever be re-enabled; CI coverage is verified by a dedicated pipeline step that queries the
  SonarCloud API for the `coverage` measure of the `main` branch.

## 3. Trivy results

Tooling: Trivy **0.77.0** (`trivy image`, `trivy config`), scans run locally and in CI with
`--severity HIGH,CRITICAL --ignore-unfixed --ignorefile .trivyignore --exit-code 1`.

### Container images
| Image | Initial HIGH/CRITICAL (fixable) | Fix applied | Final fixable HIGH/CRITICAL | Unfixed residual |
| --- | --- | --- | --- | --- |
| `learnhub-backend` | 18 (Debian packages + npm CLI transitive packages + express deps) | `apt-get upgrade` in runtime stage; removed bundled npm/corepack CLI; upgraded `express` 4.21.2 -> 4.22.3 (body-parser 1.20.9, path-to-regexp 0.1.13) | **0** | 10 (see below) |
| `learnhub-frontend` | 30 (1 CRITICAL brotli, 29 HIGH: openssl, musl, libxml2, busybox, curl, ...) | `apk upgrade --no-cache` in runtime stage | **0** | 0 |

**Accepted residual risk - backend base image (AR-1):** 10 HIGH/CRITICAL findings in Debian 12 base
packages (`zlib1g`, `ncurses-*`, `libsystemd0/libudev1`, `gzip`, `libacl1`, `dpkg`, `perl-base`) have **no
fixed version** published in the Debian 12 repositories at scan time, so `--ignore-unfixed` excludes them.
They are not reachable through the LearnHub API, the container runs as uid 1000 with a read-only root
filesystem and all capabilities dropped, and the base image is rebuilt regularly. They will disappear as
soon as Debian publishes patched packages and the image is rebuilt.

### Configuration (IaC) scan
Initial findings: `AWS-0104` (CRITICAL), `AWS-0107` (HIGH), `AWS-0164` (HIGH).

| ID | Finding | Resolution |
| --- | --- | --- |
| AWS-0164 | Subnet auto-assigns public IPv4 | **Fixed**: `map_public_ip_on_launch = false` (Elastic IP is used instead) |
| AWS-0104 | Security group unrestricted egress | **Accepted (AR-3)** - documented in `.trivyignore`, expires 2027-06-30 |
| AWS-0107 | Security group allows SSH from 0.0.0.0/0 | **Accepted (AR-2)** - documented in `.trivyignore`, expires 2027-06-30 |

Kubernetes manifests and both Dockerfiles: 0 HIGH/CRITICAL findings.

## 4. Accepted risks register

| ID | Risk | Why accepted | Mitigations / future work | Expiry |
| --- | --- | --- | --- | --- |
| AR-1 | 10 unfixed HIGH/CRITICAL CVEs in Debian base packages of the backend image | No patched packages exist upstream yet | Non-root, read-only rootfs, dropped capabilities, no shell access exposed, regular rebuilds, `--ignore-unfixed` gate | Re-review every rebuild |
| AR-2 | SSH (22) open to `0.0.0.0/0` (Trivy AWS-0107) | The pipeline deploys from GitHub-hosted runners whose IPs are dynamic; the brief explicitly allows public SSH for CI runners | ed25519 key-only authentication (no passwords), IMDSv2 enforced, dedicated IAM user with least privilege, host key pinned in CI, key removed after each job. Future: GitHub self-hosted runners with fixed IPs, EC2 Instance Connect Endpoint or SSM Session Manager | 2027-06-30 |
| AR-3 | Unrestricted egress from the security group (Trivy AWS-0104) | Single-node demo host must pull Docker images, Helm charts, apt packages, GitHub code and reach Let's Encrypt/SonarCloud | Ingress is tightly restricted; host runs only the LearnHub stack. Future: VPC endpoints + NAT gateway with allow-listed domains | 2027-06-30 |
| AR-4 | HTTP only (no TLS) on 30080/30030/30090 | No domain name is available for the project (Let's Encrypt requires a DNS name) | JWT is sent only to the same origin; passwords hashed with bcrypt; Grafana/Prometheus restricted to the admin IP. For production: Route 53 domain + ACM/Let's Encrypt + ingress TLS + HSTS | Re-review when a domain is available |
| AR-5 | JWT stored in `localStorage` | Simplest SPA flow for the assignment | React escapes all rendered output (no `dangerouslySetInnerHTML`), strict CSP can be added at nginx; token expires after 2 hours. Future: HttpOnly + Secure + SameSite cookies | 2027-06-30 |
| AR-6 | Ansible Vault password file and `.env` live next to the project (gitignored) | Single-operator semester project | Files are excluded from git (verified by `git check-ignore` and gitleaks); in production use AWS Secrets Manager / SSM Parameter Store | 2027-06-30 |
| AR-7 | Ubuntu host user is in the `docker` group | Required by minikube's docker driver | Only the `ubuntu` user exists; no other tenants. Docker root-equivalence is inherent to the docker driver | 2027-06-30 |
| AR-8 | minikube single-node control plane on a public EC2 | Assignment scope: single-node minikube by default | API server is not exposed by the security group; kubeconfig stays on the host. Multi-node option is documented in README | 2027-06-30 |

> Note: the LearnHub AWS account is on the Free Tier plan, which rejects `t3.large`. The deployment uses
> the free-tier-eligible `m7i-flex.large` (same 2 vCPU / 8 GiB) through the configurable
> `instance_type` variable.
