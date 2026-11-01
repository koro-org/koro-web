#!/usr/bin/env bash
# Gerçek backend'li uçtan uca testin yığını (WEB-055): koro-backend `loadtest/compose.yaml` (PostgreSQL, Redis,
# Mailpit, SeaweedFS, `koro api` + `koro worker`) + `e2e-real/compose.yaml` bindirmesi, migration + referans + demo
# verisi + `e2e-real/prep.sql`. CI'da (.github/workflows/e2e-real.yml) koşar; geliştirici makinesinde koşturma (Mac
# yük kuralı), gerekirse yalnız koro-files `scripts/serial.sh` ile.
#
#   scripts/e2e-real-stack.sh up     # imaj (GHCR'de koro-backend commit'inin imajı, yoksa kaynaktan) + yığın
#   scripts/e2e-real-stack.sh wait   # arka planda başlatılan `up` bitene kadar bekle (CI)
#   scripts/e2e-real-stack.sh logs <dizin>
#   scripts/e2e-real-stack.sh down
#
# Ortam: KORO_BACKEND_DIR (varsayılan: bu deponun yanındaki `backend`), KORO_API_WEB_KEY ve KORO_REVALIDATE_SECRET
# (koşuya özgü; web de aynı değerleri alır), KORO_DEMO_PASSWORD (sentetik demo parolası), E2E_REAL_READY_FILE.
set -euo pipefail

WEB_DIR=$(cd "$(dirname "$0")/.." && pwd)
BACKEND_DIR=$(cd "${KORO_BACKEND_DIR:-$WEB_DIR/../backend}" && pwd)
READY_FILE=${E2E_REAL_READY_FILE:-${RUNNER_TEMP:-/tmp}/koro-e2e-real.ready}
IMAGE=koro-loadtest:local
GHCR=ghcr.io/koro-org/koro-backend

export COMPOSE_FILE="$BACKEND_DIR/loadtest/compose.yaml:$WEB_DIR/e2e-real/compose.yaml"
export COMPOSE_PROJECT_NAME=koro-e2e-real
export COMPOSE_PROFILES=setup

log() { printf '[e2e-real-stack %s] %s\n' "$(date -u +%H:%M:%S)" "$*"; }

image() {
  local sha
  sha=$(git -C "$BACKEND_DIR" rev-parse HEAD)
  # koro-backend CI'ı main'deki her commit'in imajını GHCR'a gönderir (yalnız taramalar geçince; `latest` yok).
  # Paket erişilemezse ya da imaj henüz yoksa kaynaktan derlenir (deploy/Dockerfile).
  if timeout 180 docker pull --quiet "$GHCR:$sha" >/dev/null 2>&1; then
    docker tag "$GHCR:$sha" "$IMAGE"
    log "imaj: $GHCR:$sha"
  else
    log "imaj GHCR'de yok ya da erişilemiyor; kaynaktan derleniyor ($sha)"
    GIT_SHA=$sha docker compose build migrate
  fi
}

up() {
  rm -f "$READY_FILE" "$WEB_DIR/e2e-real/.state.json"
  # Yarıda kalırsa (set -e) bekleyen `wait` hemen düşsün.
  trap '[[ -f $READY_FILE ]] || echo fail >"$READY_FILE"' EXIT
  : "${KORO_API_WEB_KEY:?KORO_API_WEB_KEY gerekli}" "${KORO_REVALIDATE_SECRET:?KORO_REVALIDATE_SECRET gerekli}"
  image
  log "altyapı"
  docker compose up -d --wait --wait-timeout 300 postgres redis mailpit seaweedfs
  log "bucket'lar, migration, referans + demo verisi"
  docker compose run --rm seaweedfs-buckets
  docker compose run --rm migrate
  docker compose run --rm seed-reference
  docker compose run --rm seed-demo | tail -n 5
  docker compose exec -T postgres psql -U postgres -d koro -v ON_ERROR_STOP=1 -q <"$WEB_DIR/e2e-real/prep.sql"
  log "api + worker"
  docker compose up -d --wait --wait-timeout 180 api worker
  curl -fsS --retry 10 --retry-delay 2 --retry-all-errors -o /dev/null http://127.0.0.1:8080/readyz
  echo ok >"$READY_FILE"
  log "hazır"
}

wait_ready() {
  local deadline=$((SECONDS + ${E2E_REAL_WAIT_SECONDS:-900}))
  while ((SECONDS < deadline)); do
    if [[ -f $READY_FILE ]]; then
      [[ $(cat "$READY_FILE") == ok ]] && return 0
      log "yığın kurulamadı"
      return 1
    fi
    sleep 5
  done
  log "yığın ${E2E_REAL_WAIT_SECONDS:-900} sn içinde hazır olmadı"
  return 1
}

logs() {
  local dir=${1:?log dizini gerekli}
  mkdir -p "$dir"
  for svc in api worker postgres mailpit; do
    docker compose logs --no-color --timestamps "$svc" 2>&1 | gzip >"$dir/$svc.log.gz" || true
  done
}

down() {
  docker compose down -v --remove-orphans
}

case "${1:-}" in
  up) up ;;
  wait) wait_ready ;;
  logs) logs "${2:-}" ;;
  down) down ;;
  *)
    echo "kullanım: $0 up|wait|logs <dizin>|down" >&2
    exit 2
    ;;
esac
