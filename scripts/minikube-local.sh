#!/usr/bin/env bash
# Deploys LearnHub to a local single-node minikube cluster.
# Usage (inside WSL/Linux with docker, minikube, kubectl installed):
#   bash scripts/minikube-local.sh
# Secrets are read from .env (gitignored) and applied directly to the cluster;
# they are never written into k8s manifests or committed.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"
ENV_FILE="${ENV_FILE:-$ROOT/.env}"
NS="learnhub"
OVERLAY="k8s/overlays/minikube"

if [[ ! -f "$ENV_FILE" ]]; then
  echo "ERROR: $ENV_FILE not found. Copy .env.example to .env and fill in real values." >&2
  exit 1
fi

# Load KEY=value lines (values may contain spaces) without printing them
while IFS= read -r line || [[ -n "$line" ]]; do
  line="${line%$'\r'}"
  case "$line" in ''|'#'*) continue;; esac
  export "$line"
done < "$ENV_FILE"

echo "==> Ensuring minikube is running"
if ! minikube status >/dev/null 2>&1; then
  minikube start --driver=docker --cpus="${MINIKUBE_CPUS:-2}" --memory="${MINIKUBE_MEMORY:-4096}" --disk-size="${MINIKUBE_DISK:-12g}"
fi
kubectl config use-context minikube >/dev/null

echo "==> Building images with the host Docker daemon"
docker build -q -t learnhub-backend:local ./backend
docker build -q -t learnhub-frontend:local ./frontend

echo "==> Loading images into the minikube node"
# Works with both the docker and containerd runtimes of minikube.
minikube image load learnhub-backend:local
minikube image load learnhub-frontend:local

echo "==> Applying namespace and secrets (values from $ENV_FILE, never printed)"
kubectl apply -f k8s/base/namespace.yaml

kubectl -n "$NS" create secret generic learnhub-db-secret \
  --from-literal=POSTGRES_USER="$POSTGRES_USER" \
  --from-literal=POSTGRES_PASSWORD="$POSTGRES_PASSWORD" \
  --from-literal=POSTGRES_DB="$POSTGRES_DB" \
  --dry-run=client -o yaml | kubectl apply -f - >/dev/null

kubectl -n "$NS" create secret generic learnhub-backend-secret \
  --from-literal=DATABASE_URL="$DATABASE_URL" \
  --from-literal=JWT_SECRET="$JWT_SECRET" \
  --from-literal=SEED_ADMIN_NAME="$SEED_ADMIN_NAME" \
  --from-literal=SEED_ADMIN_EMAIL="$SEED_ADMIN_EMAIL" \
  --from-literal=SEED_ADMIN_PASSWORD="$SEED_ADMIN_PASSWORD" \
  --from-literal=SEED_TEACHER_NAME="$SEED_TEACHER_NAME" \
  --from-literal=SEED_TEACHER_EMAIL="$SEED_TEACHER_EMAIL" \
  --from-literal=SEED_TEACHER_PASSWORD="$SEED_TEACHER_PASSWORD" \
  --from-literal=SEED_STUDENT_NAME="$SEED_STUDENT_NAME" \
  --from-literal=SEED_STUDENT_EMAIL="$SEED_STUDENT_EMAIL" \
  --from-literal=SEED_STUDENT_PASSWORD="$SEED_STUDENT_PASSWORD" \
  --dry-run=client -o yaml | kubectl apply -f - >/dev/null

echo "==> Applying manifests from $OVERLAY"
kubectl kustomize --load-restrictor LoadRestrictionsNone "$OVERLAY" | kubectl apply -f -

# Make sure pods pick up freshly loaded images even when the tag is unchanged
kubectl -n "$NS" rollout restart deployment/backend deployment/frontend

echo "==> Waiting for rollouts"
kubectl -n "$NS" rollout status deployment/db --timeout=240s
kubectl -n "$NS" rollout status deployment/backend --timeout=240s
kubectl -n "$NS" rollout status deployment/frontend --timeout=240s

echo "==> Seeding demo data (idempotent)"
kubectl -n "$NS" exec deploy/backend -- node scripts/seed.js

echo "==> Done"
kubectl -n "$NS" get pods,pvc,svc
echo "App URL: http://$(minikube ip):30080"  # NOSONAR - local minikube has no TLS (documented accepted risk AR-4)
