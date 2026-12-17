# LearnHub LMS - DevOps Semester Project

LearnHub is a 3-tier Learning Management System used as the application for a complete DevOps lifecycle:
source control, CI/CD, containers, Kubernetes, infrastructure as code, configuration management,
observability and DevSecOps.

> Full documentation (architecture diagram, stage-by-stage runbook, screenshots, security trade-offs,
> cost, teardown and viva Q&A) lives in this README and is completed in Stage 11.

## Repository layout

| Path | Purpose |
| --- | --- |
| `frontend/` | React 18 + Vite single-page app served by unprivileged nginx (port 8080) |
| `backend/` | Node.js 22 + Express REST API (JWT auth, RBAC, Prometheus metrics) |
| `db/` | Idempotent PostgreSQL 16 schema (`db/init/001_schema.sql`) |
| `docker-compose.yml` | Local 3-tier stack (db, backend, seed, frontend) |
| `selenium-tests/` | Python + pytest + Selenium Page Object E2E suite |
| `k8s/` | Kustomize base + minikube overlay (added in Stage 4) |
| `terraform/` | AWS VPC, EC2, EIP, security groups (Stage 5) |
| `ansible/` | Server configuration and Kubernetes deployment roles (Stage 6) |
| `monitoring/` | kube-prometheus-stack values, ServiceMonitor, Grafana dashboard (Stage 7) |
| `.github/workflows/` | CI/CD pipeline (Stage 10) |
| `docs/` | Security notes and supporting documentation |

## Quick start (local Docker Compose)

```bash
cp .env.example .env          # then fill in strong values (never commit .env)
docker compose up -d --build  # db, backend, seed, frontend
# open http://localhost:8080
```

Demo accounts are created by the seed script from environment variables (`SEED_*`). Passwords are never
stored in this repository.
