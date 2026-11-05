#!/usr/bin/env bash
# koro-web imajının koro-infra sözleşmesini sınar (CI; yerelde imaj derlenmez — Mac yük kuralı):
#   - yetkisiz kullanıcı (uid 1000), HOSTNAME=0.0.0.0 ile dışarıdan erişilebilir port 3000
#   - GET /healthz → 200; /robots.txt üretimde çalışıyor (env doğrulaması geçiyor)
#   - KORO_REVALIDATE_SECRET_FILE okunuyor: imzasız webhook 401 (sır yoksa 503 olurdu)
#   - abonelikten çıkma (WEB-037): sayfa no-referrer + noindex; RFC 8058 POST'u proxy'de route handler'a gider
#   - dil yeniden yazımı vekil arkasında (OPS-015): / ve /giris 200 (yabancı Host + X-Forwarded-Proto https,
#     X-Forwarded-Host'lu ve X-Forwarded-Host'suz), /tr/giris → /giris tek yönlendirme, iç adres sızmaz, döngü yok
#   - PWA (WEB-057/065): /sw.js 200 + JavaScript + Cache-Control: no-cache + kendi CSP'si; manifest 200 + JSON;
#     KORO_SERVICE_WORKER=off ile ayrı kapsayıcıda /sw.js 404 (acil kapatma anahtarı)
#   - SIGTERM: /healthz 503'e döner, gecikmeden sonra süreç kendiliğinden çıkar (kesintisiz kapanış)
# Kullanım: scripts/docker-smoke.sh <imaj>
set -Eeuo pipefail

image="${1:?kullanım: docker-smoke.sh <imaj>}"
name="koro-web-smoke-$$"
name_off="koro-web-smoke-sw-off-$$"
port="${SMOKE_PORT:-3999}"
port_off="${SMOKE_PORT_SW_OFF:-3998}"
work="$(mktemp -d)"
cleanup() {
  docker rm -f -v "$name" "$name_off" >/dev/null 2>&1 || true
  rm -rf "$work"
}
trap cleanup EXIT

# Yalnız test sırrı (rastgele, bu koşuya özgü); kapsayıcıdaki node kullanıcısı okuyabilsin.
openssl rand -hex 32 >"$work/revalidate"
chmod 0444 "$work/revalidate"

# start <ad> <port> [ek docker run argümanı…]: ortak sözleşme ortamıyla kapsayıcı başlatır.
start() {
  local container="$1" host_port="$2"
  shift 2
  docker run -d --name "$container" -p "127.0.0.1:$host_port:3000" \
    --cap-drop ALL \
    -v "$work/revalidate:/run/secrets/revalidate:ro" \
    -e KORO_API_INTERNAL_URL=http://koro-api.invalid:8080 \
    -e KORO_PUBLIC_SITE_URL=https://koro.example.invalid \
    -e KORO_REVALIDATE_SECRET_FILE=/run/secrets/revalidate \
    -e KORO_NOINDEX=true \
    -e KORO_SHUTDOWN_DELAY_SECONDS=3 \
    "$@" "$image" >/dev/null
}

code() { curl -s -o /dev/null -w '%{http_code}' "$@" || true; }
# wait_healthy <taban adres>: /healthz 200 olana dek en çok 30 sn.
wait_healthy() {
  for _ in $(seq 1 30); do
    [ "$(code "$1/healthz")" = 200 ] && break
    sleep 1
  done
}
failing="$name"
fail() {
  echo "SMOKE BAŞARISIZ: $*" >&2
  docker logs "$failing" >&2 || true
  exit 1
}

start "$name" "$port"
base="http://127.0.0.1:$port"
wait_healthy "$base"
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

# Başlık değeri: ad büyük/küçük harf duyarsız, değer satır sonu (CR) atılarak.
header() { grep -i "^$1:" "$2" | head -n 1 | cut -d: -f2- | tr -d '\r' | sed 's/^ *//'; }

# Dil yeniden yazımı vekil arkasında (OPS-015; WEB-037/048c bulgusu): öneksiz sayfa next-intl'in iç yeniden yazımıyla
# 200 döner, dış adrese vekil (307 döngüsü) ya da TLS denemesi (500) olmaz. Üç başlık kümesi: doğrudan; Traefik gibi
# (X-Forwarded-Proto https + dış Host + X-Forwarded-Host); X-Forwarded-Host'suz (bulguda 500 veren durum).
# Dil önekli varsayılan dil (/tr/giris) öneksiz adrese tek yönlendirme alır; Location iç adres (localhost, 0.0.0.0,
# 127.0.0.1) taşımaz. Go bu kapsayıcıda yok: / ve /giris Go'suz çizilir.
ext_host=koro.example.invalid
lang_check() { # lang_check <ad> [curl başlık argümanı…]
  local label="$1" path c loc
  shift
  for path in / /giris; do
    c="$(curl -s -o /dev/null -D "$work/lang.headers" -w '%{http_code}' --max-redirs 0 "$@" "$base$path" || true)"
    [ "$c" = 200 ] || fail "dil yeniden yazımı ($label): $path 200 değil ($c; Location: $(header location "$work/lang.headers"))"
  done
  c="$(curl -s -o /dev/null -D "$work/lang.headers" -w '%{http_code}' --max-redirs 0 "$@" "$base/tr/giris" || true)"
  loc="$(header location "$work/lang.headers")"
  case "$c" in 307 | 308) ;; *) fail "dil yeniden yazımı ($label): /tr/giris yönlendirmesi 307/308 değil ($c)" ;; esac
  case "$loc" in
    *localhost* | *0.0.0.0* | *127.0.0.1*) fail "dil yeniden yazımı ($label): Location iç adres taşıyor ($loc)" ;;
    /giris | http*://*/giris) ;;
    *) fail "dil yeniden yazımı ($label): /tr/giris → /giris değil ($loc)" ;;
  esac
}
lang_check doğrudan
lang_check traefik -H "Host: $ext_host" -H 'X-Forwarded-Proto: https' -H "X-Forwarded-Host: $ext_host"
lang_check "X-Forwarded-Host yok" -H "Host: $ext_host" -H 'X-Forwarded-Proto: https'
# Döngü yok: yönlendirmeler izlenince en çok 3 adımda 200.
loop_code="$(curl -s -o /dev/null -w '%{http_code}' -L --max-redirs 3 "$base/tr/giris" || true)"
[ "$loop_code" = 200 ] || fail "/tr/giris yönlendirmeleri izlenince 200 değil ($loop_code; döngü?)"

# PWA (WEB-057): service worker betiği ve manifest.
sw_code="$(curl -s -D "$work/sw.headers" -o "$work/sw.js" -w '%{http_code}' "$base/sw.js" || true)"
[ "$sw_code" = 200 ] || fail "/sw.js 200 değil ($sw_code)"
header content-type "$work/sw.headers" | grep -Eqi '^(application|text)/javascript' ||
  fail "/sw.js Content-Type JavaScript değil ($(header content-type "$work/sw.headers"))"
[ "$(header cache-control "$work/sw.headers")" = no-cache ] ||
  fail "/sw.js Cache-Control: no-cache değil ($(header cache-control "$work/sw.headers"))"
header content-security-policy "$work/sw.headers" | grep -q "script-src 'none'" ||
  fail "/sw.js kendi CSP başlığını taşımıyor"
[ -s "$work/sw.js" ] || fail "/sw.js gövdesi boş"
mf="$base/pwa/manifest.tr.webmanifest"
mf_code="$(curl -s -D "$work/manifest.headers" -o "$work/manifest.json" -w '%{http_code}' "$mf" || true)"
[ "$mf_code" = 200 ] || fail "manifest 200 değil ($mf_code)"
header content-type "$work/manifest.headers" | grep -qi 'json' || fail "manifest Content-Type JSON değil"
# Kapsayıcı imajında node var; JSON'u ve zorunlu alanları onunla denetle (koşucuda jq şartı yok).
docker exec -i "$name" node -e '
  let s = ""; process.stdin.on("data", (d) => (s += d)).on("end", () => {
    const m = JSON.parse(s);
    if (!m.name || !m.start_url || !Array.isArray(m.icons) || m.icons.length === 0) process.exit(1);
  });' <"$work/manifest.json" || fail "manifest geçerli JSON değil ya da name/start_url/icons eksik"

# Acil kapatma anahtarı: ayrı kapsayıcıda KORO_SERVICE_WORKER=off → /sw.js 404, sayfa sunumu sürer.
failing="$name_off"
start "$name_off" "$port_off" -e KORO_SERVICE_WORKER=off
base_off="http://127.0.0.1:$port_off"
wait_healthy "$base_off"
[ "$(code "$base_off/healthz")" = 200 ] || fail "KORO_SERVICE_WORKER=off kapsayıcısında /healthz 200 değil"
off_code="$(code "$base_off/sw.js")"
[ "$off_code" = 404 ] || fail "KORO_SERVICE_WORKER=off iken /sw.js 404 değil ($off_code)"
docker rm -f -v "$name_off" >/dev/null 2>&1 || true
failing="$name"

docker kill --signal TERM "$name" >/dev/null
sleep 1
[ "$(code "$base/healthz")" = 503 ] || fail "SIGTERM sonrası /healthz 503 değil"
for _ in $(seq 1 20); do
  [ "$(docker inspect -f '{{.State.Running}}' "$name")" = false ] && break
  sleep 1
done
[ "$(docker inspect -f '{{.State.Running}}' "$name")" = false ] || fail "SIGTERM sonrası süreç çıkmadı"
echo "smoke tamam: healthz, uid, robots, _FILE sırrı, abonelikten çıkma, dil yeniden yazımı (vekil başlıkları), PWA (sw.js, manifest, kapatma anahtarı), kesintisiz kapanış (çıkış kodu $(docker inspect -f '{{.State.ExitCode}}' "$name"))"
