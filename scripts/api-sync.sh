#!/usr/bin/env bash
# Backend API sözleşmesini (koro-backend, public) belirli bir sürümden indirir ve istemciyi yeniden üretir.
# koro-mobile'daki scripts/api-sync.sh ile aynı düzen: api/{openapi.yaml,problems.json,SOURCE}.
# Kullanım: npm run api:sync            → main'in son hali
#           npm run api:sync -- <ref>   → belirli dal, etiket ya da commit
set -euo pipefail

REPO="koro-org/koro-backend"
REF="${1:-main}"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

if [[ "$REF" =~ ^[0-9a-f]{40}$ ]]; then
  SHA="$REF"
else
  SHA="$(git ls-remote "https://github.com/$REPO" "$REF" "refs/heads/$REF" "refs/tags/$REF" | head -n1 | cut -f1)"
fi
if [[ -z "${SHA:-}" ]]; then
  echo "Bulunamadı: $REPO@$REF" >&2
  exit 1
fi

BASE="https://raw.githubusercontent.com/$REPO/$SHA/openapi"
curl -fsSL "$BASE/openapi.yaml" -o api/openapi.yaml
curl -fsSL "$BASE/problems.json" -o api/problems.json
printf 'repo: %s\ncommit: %s\nsynced_at: %s\n' "$REPO" "$SHA" "$(date -u +%Y-%m-%dT%H:%M:%SZ)" > api/SOURCE

echo "Sözleşme alındı: $REPO@${SHA:0:12}"
npm run --silent api:gen
