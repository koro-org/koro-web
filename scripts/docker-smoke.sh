#!/usr/bin/env bash
# koro-web imajının koro-infra sözleşmesini sınar (CI; yerelde imaj derlenmez — Mac yük kuralı):
#   - yetkisiz kullanıcı (uid 1000), HOSTNAME=0.0.0.0 ile dışarıdan erişilebilir port 3000
#   - GET /healthz → 200; /robots.txt üretimde çalışıyor (env doğrulaması geçiyor)
#   - KORO_REVALIDATE_SECRET_FILE okunuyor: imzasız webhook 401 (sır yoksa 503 olurdu)
#   - abonelikten çıkma (WEB-037): sayfa no-referrer + noindex; RFC 8058 POST'u proxy'de route handler'a gider
#   - SIGTERM: /healthz 503'e döner, gecikmeden sonra süreç kendiliğinden çıkar (kesintisiz kapanış)
# Kullanım: scripts/docker-smoke.sh <imaj>
set -Eeuo pipefail

image="${1:?kullanım: docker-smoke.sh <imaj>}"
name="koro-web-smoke-$$"
port="${SMOKE_PORT:-3999}"
work="$(mktemp -d)"
cleanup() {
  docker rm -f -v "$name" >/dev/null 2>&1 || true
  rm -rf "$work"
}
trap cleanup EXIT

# Yalnız test sırrı (rastgele, bu koşuya özgü); kapsayıcıdaki node kullanıcısı okuyabilsin.
openssl rand -hex 32 >"$work/revalidate"
chmod 0444 "$work/revalidate"

docker run -d --name "$name" -p "127.0.0.1:$port:3000" \
  --cap-drop ALL \
  -v "$work/revalidate:/run/secrets/revalidate:ro" \
  -e KORO_API_INTERNAL_URL=http://koro-api.invalid:8080 \
  -e KORO_PUBLIC_SITE_URL=https://koro.example.invalid \
  -e KORO_REVALIDATE_SECRET_FILE=/run/secrets/revalidate \
  -e KORO_NOINDEX=true \
  -e KORO_SHUTDOWN_DELAY_SECONDS=3 \
  "$image" >/dev/null

base="http://127.0.0.1:$port"
code() { curl -s -o /dev/null -w '%{http_code}' "$@" || true; }

for _ in $(seq 1 30); do
  [ "$(code "$base/healthz")" = 200 ] && break
  sleep 1
done
fail() {
  echo "SMOKE BAŞARISIZ: $*" >&2
  docker logs "$name" >&2 || true
  exit 1
}
[ "$(code "$base/healthz")" = 200 ] || fail "/healthz 200 değil"
[ "$(docker exec "$name" id -u)" = 1000 ] || fail "kullanıcı uid 1000 değil"
[ "$(code "$base/robots.txt")" = 200 ] || fail "/robots.txt 200 değil"
curl -s "$base/robots.txt" | grep -q 'Disallow: /' || fail "KORO_NOINDEX=true robots'a yansımadı"
rv="$(code -X POST -H 'content-type: application/json' --data '{"tags":["sitemap"]}' "$base/api/revalidate")"
[ "$rv" = 401 ] || fail "imzasız webhook 401 değil ($rv): KORO_REVALIDATE_SECRET_FILE okunmadı mı?"
# Biçim dışı belirteç (201 karakter): sayfa ve handler Go'ya gitmeden cevaplar.
unsub="$base/abonelikten-cik/$(printf 'A%.0s' $(seq 1 201))"
curl -s -D "$work/unsub.headers" -o /dev/null "$unsub" || true
grep -qi '^referrer-policy: no-referrer' "$work/unsub.headers" || fail "abonelikten çıkma sayfasında Referrer-Policy: no-referrer yok"
grep -qi '^x-robots-tag: noindex' "$work/unsub.headers" || fail "abonelikten çıkma sayfasında X-Robots-Tag: noindex yok"
oc="$(code -X POST -H 'content-type: application/x-www-form-urlencoded' --data 'List-Unsubscribe=One-Click' "$unsub")"
[ "$oc" = 422 ] || fail "RFC 8058 POST'u route handler'a ulaşmadı ($oc)"

docker kill --signal TERM "$name" >/dev/null
sleep 1
[ "$(code "$base/healthz")" = 503 ] || fail "SIGTERM sonrası /healthz 503 değil"
for _ in $(seq 1 20); do
  [ "$(docker inspect -f '{{.State.Running}}' "$name")" = false ] && break
  sleep 1
done
[ "$(docker inspect -f '{{.State.Running}}' "$name")" = false ] || fail "SIGTERM sonrası süreç çıkmadı"
echo "smoke tamam: healthz, uid, robots, _FILE sırrı, abonelikten çıkma, kesintisiz kapanış (çıkış kodu $(docker inspect -f '{{.State.ExitCode}}' "$name"))"
