#!/usr/bin/env bash
# Prints the IMAGE_TAG value from a deploy.<env> file.
#
#   .github/scripts/read-image-tag.sh backend/deploy.uat
#
# Prints an empty line if IMAGE_TAG is unset or empty (the caller decides
# whether that means "skip"). Exits 1 if the file is missing or the tag is
# not a valid Docker tag.
set -euo pipefail

file="${1:?usage: read-image-tag.sh <deploy-file>}"

if [[ ! -f "$file" ]]; then
  echo "::error file=${file}::Deploy file not found: ${file}" >&2
  exit 1
fi

# Last uncommented IMAGE_TAG= line wins; strip whitespace and quotes.
tag="$(grep -E '^[[:space:]]*IMAGE_TAG[[:space:]]*=' "$file" | tail -n 1 | cut -d= -f2- | tr -d "[:space:]\"'" || true)"

# Docker tag grammar: [A-Za-z0-9_][A-Za-z0-9_.-]{0,127}
if [[ -n "$tag" && ! "$tag" =~ ^[A-Za-z0-9_][A-Za-z0-9_.-]{0,127}$ ]]; then
  echo "::error file=${file}::IMAGE_TAG '${tag}' is not a valid Docker image tag" >&2
  exit 1
fi

echo "$tag"
