#!/bin/sh
# Secret scan: working tree (tracked + untracked-not-ignored files) and full git history.
# Gitignored .env is excluded from the tree scan; it must stay ignored and untracked.
set -e
cd "$(git rev-parse --show-toplevel)"

if git ls-files --error-unmatch .env >/dev/null 2>&1; then
  echo "scan: .env is tracked by git" >&2; exit 1
fi
if [ -e .env ] && ! git check-ignore -q .env; then
  echo "scan: .env exists but is not gitignored" >&2; exit 1
fi

tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
git ls-files -co --exclude-standard -z | tar --null -T - -cf - | tar -xf - -C "$tmp"
gitleaks dir "$tmp" --config .gitleaks.toml --redact
gitleaks git . --config .gitleaks.toml --redact
npx tsx scripts/scan-secrets.ts
