#!/usr/bin/env bash
# Uploads deploy/env-secrets/<env>.env to the GitHub Environment <env>
# (creating the environment if needed). Requires the GitHub CLI, logged in:
#   gh auth login
#
#   bash deploy/set-env-secrets.sh dev        # or uat, prd
#
# Plain KEY=VALUE lines become environment secrets. *_FILE keys are read from
# the named file, so multi-line values (SSH key, known_hosts) upload intact.
# APP_URL becomes an environment variable, not a secret.
set -euo pipefail

env_name="${1:?usage: set-env-secrets.sh <dev|uat|prd>}"
case "$env_name" in dev|uat|prd) ;; *) echo "environment must be dev, uat or prd" >&2; exit 1 ;; esac

cd "$(git rev-parse --show-toplevel)"
file="deploy/env-secrets/${env_name}.env"
[[ -f "$file" ]] || { echo "$file not found. Copy ${file}.example and fill it in." >&2; exit 1; }
command -v gh >/dev/null || { echo "GitHub CLI (gh) is not installed: https://cli.github.com" >&2; exit 1; }

repo="$(gh repo view --json nameWithOwner -q .nameWithOwner)"
echo "Target: ${repo}, environment '${env_name}'"

# Create the environment if it does not exist yet (idempotent).
gh api --method PUT "repos/${repo}/environments/${env_name}" --silent

required=(DEPLOY_HOST DEPLOY_USER DEPLOY_PATH DEPLOY_SSH_KEY DEPLOY_KNOWN_HOSTS)
set_keys=()

while IFS= read -r line || [[ -n "$line" ]]; do
  line="${line%$'\r'}"
  [[ -z "${line//[[:space:]]/}" || "$line" =~ ^[[:space:]]*# ]] && continue
  key="${line%%=*}"; key="${key//[[:space:]]/}"
  value="${line#*=}"
  value="${value#"${value%%[![:space:]]*}"}"; value="${value%"${value##*[![:space:]]}"}"
  value="${value%\"}"; value="${value#\"}"
  [[ -z "$value" ]] && { echo "skip ${key} (empty)"; continue; }

  if [[ "$key" == APP_URL ]]; then
    gh variable set APP_URL --env "$env_name" --body "$value"
    echo "set variable APP_URL"
  elif [[ "$key" == *_FILE ]]; then
    name="${key%_FILE}"
    [[ -f "$value" ]] || { echo "${key}: file '${value}' not found" >&2; exit 1; }
    gh secret set "$name" --env "$env_name" < "$value"
    echo "set secret ${name} (from ${value})"
    set_keys+=("$name")
  else
    printf '%s' "$value" | gh secret set "$key" --env "$env_name"
    echo "set secret ${key}"
    set_keys+=("$key")
  fi
done < "$file"

missing=()
for k in "${required[@]}"; do
  [[ " ${set_keys[*]} " == *" ${k} "* ]] || missing+=("$k")
done
if (( ${#missing[@]} )); then
  echo "WARNING: still missing for '${env_name}': ${missing[*]}" >&2
  exit 1
fi
echo "Done. Re-run the failed deploy in the Actions tab."
