#!/usr/bin/env bash
# Wrapper around ansible-playbook.
# ANSIBLE_CONFIG is set explicitly because this repository may live on a
# world-writable Windows mount (/mnt/e), where Ansible ignores ./ansible.cfg.
# Usage: bash ansible/run-playbook.sh [extra ansible-playbook args]
set -euo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
export ANSIBLE_CONFIG="$HERE/ansible.cfg"
cd "$HERE"

if [[ ! -f inventory.ini ]]; then
  bash scripts/generate-inventory.sh
fi

exec ansible-playbook playbook.yml "$@"
