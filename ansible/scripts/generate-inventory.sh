#!/usr/bin/env bash
# Generates ansible/inventory.ini from the Terraform state (public IP / Elastic IP).
# Run from anywhere:  bash ansible/scripts/generate-inventory.sh
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
STATE_FILE="${TF_STATE_FILE:-$ROOT/terraform/terraform.tfstate}"
INVENTORY="${INVENTORY_FILE:-$ROOT/ansible/inventory.ini}"
SSH_KEY="${SSH_KEY_FILE:-$HOME/.ssh/learnhub-ec2}"

if [[ ! -f "$STATE_FILE" ]]; then
  echo "ERROR: Terraform state not found at $STATE_FILE. Run terraform apply first." >&2
  exit 1
fi

if command -v jq >/dev/null 2>&1; then
  PUBLIC_IP="$(jq -r '.outputs.public_ip.value' "$STATE_FILE")"
else
  PUBLIC_IP="$(python3 -c 'import json,sys; print(json.load(open(sys.argv[1]))["outputs"]["public_ip"]["value"])' "$STATE_FILE")"
fi

if [[ -z "$PUBLIC_IP" || "$PUBLIC_IP" = "null" ]]; then
  echo "ERROR: public_ip output missing from $STATE_FILE" >&2
  exit 1
fi

cat > "$INVENTORY" <<EOF
# Generated from Terraform outputs by ansible/scripts/generate-inventory.sh
# Do not commit this file (it is gitignored).
[learnhub]
learnhub-ec2 ansible_host=$PUBLIC_IP ansible_user=ubuntu ansible_ssh_private_key_file=$SSH_KEY

[learnhub:vars]
ansible_python_interpreter=/usr/bin/python3
EOF

echo "Wrote $INVENTORY for learnhub-ec2 (ansible_host=$PUBLIC_IP, key=$SSH_KEY)"
