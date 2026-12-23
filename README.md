# koro-web

Koro web uygulaması — Next.js (App Router), SSR + ince BFF. Yetki, iş kuralları ve veri **Go API**'de (`koro-org/koro-backend`); bu uygulama sayfaları sunucuda hazırlar ve Go'yu iç ağdan, kullanıcının oturum cookie'sini ileterek çağırır. Mimari: koro-docs `docs/reports/teknik-rapor.txt` §2.2, §4; ADR-0001/0002/0005/0006.

## Gereksinimler

- Node.js 24 LTS (`.nvmrc`: 24.23.0), npm 11
- Yerelde Go API (isteğe bağlı): `KORO_API_INTERNAL_URL` (varsayılan `http://localhost:8080`)

## Geliştirme

```bash
cp .env.example .env.local   # değerleri açıklamalara göre doldur
npm install                  # postinstall API istemcisini üretir (src/lib/api/generated, git'e girmez)
npm run dev                  # http://localhost:3000 ; /api/v1/* → KORO_API_INTERNAL_URL
npm run check                # typecheck + lint + prettier + vitest
npm run build                # .next/standalone
```

Standalone sunucuyu elle çalıştırırken `HOSTNAME=0.0.0.0` kullan (Dockerfile'daki gibi): `127.0.0.1` ile next-intl'in dil rewrite'ı dış rewrite sayılıp 307 döngüsüne (`X-Forwarded-Proto: https` ile 500'e) giriyor; üretim derlemesi geri döngü IP'li `HOSTNAME` ile açılmaz (OPS-015, `listenHostnameError`).

## API sözleşmesi

`api/openapi.yaml` ve `api/problems.json`, koro-backend'in `openapi/` klasörünün kopyasıdır; hangi commit'ten alındığı `api/SOURCE`'ta yazar. Güncellemek için:

```bash
npm run api:sync              # koro-backend main
npm run api:sync -- <ref>     # dal, etiket ya da 40 karakterlik commit
```

Orval (`orval.config.ts`) üretir: TanStack Query hook'ları + istek fonksiyonları + URL yardımcıları (`endpoints/`), tipler (`model/`), Zod 4 şemaları (`zod/`); `scripts/gen-contract.mjs` Orval'ın okumadığı parçaları: hata kodları (`problem-codes.ts`), bildirim bağlantı kataloğu (`link-paths.ts`, `x-koro-link-paths`), yükleme kuralları (`upload-rules.ts`, `x-koro-upload-rules`), denetim kaydının türleri (`audit-resource-types.ts`, `x-koro-audit-resource-types`).

- Tarayıcı (Client Component): üretilen hook'lar → `src/lib/api/client.ts` (aynı origin `/api`).
- Sunucu (Server Component, Route Handler, Server Action): `serverFetch(getXxxUrl())` (oturum cookie'si iletilir, önbelleğe alınmaz) ya da public uçlar için `publicFetch` ("use cache" uyumlu).

## Mimari özet

| Konu        | Karar                                                                                          |
| ----------- | ---------------------------------------------------------------------------------------------- |
| Yönlendirme | Traefik: `/api/*` → Go, gerisi → Next (aynı origin, CORS yok)                                  |
| Oturum      | Go'nun `__Host-koro_session` HttpOnly cookie'si; Next yalnız iletir                            |
| Yetki       | Her istekte Go'da; `proxy.ts` yalnız iyimser "giriş yapmamışsa yönlendir"                      |
| Dil         | next-intl: tr (öneksiz, varsayılan) + en (`/en`)                                               |
| Önbellek    | `cacheComponents`; public veri "use cache" + tag; Go → `POST /api/revalidate` (HMAC)           |
| Güvenlik    | Nonce'lu CSP (unsafe-inline yok), HSTS, nosniff, frame-ancestors 'none', Permissions-Policy    |
| Dağıtım     | `Dockerfile` (standalone, tek container, yetkisiz kullanıcı); üretim: koro-infra (OPS-006/007) |

### Çalışma sözleşmesi (koro-infra)

- **Port** `PORT` (3000), **adres** `HOSTNAME=0.0.0.0` (imajda sabit).
- **`GET /healthz`** → `200 {"status":"ok"}`: yalnız canlılık (Go'ya bakmaz); dil öneki/CSP proxy'si uygulanmaz.
  Swarm healthcheck'i ve Traefik sağlık denetimi bunu kullanır.
- **Sırlar `*_FILE` ile:** `KORO_REVALIDATE_SECRET_FILE` (`serverEnv()` okur, `process.env`'e yazılmaz) ve
  `NEXT_SERVER_ACTIONS_ENCRYPTION_KEY_FILE` (Next kendisi `process.env`'den okuduğu için `src/instrumentation.ts`
  açılışta oraya koyar). `X` ile `X_FILE` birlikte verilemez; sondaki satır sonu kırpılır (Go ile aynı kural).
- **Web anahtarı** `KORO_API_WEB_KEY_FILE=/run/secrets/api_web_key` (BE-119, koro-infra OPS-010; isteğe bağlı):
  `publicFetch`'in GET/HEAD isteklerine `X-Koro-Web-Key` eklenir, Go bu okumaları ayrı `web_internal` kovasında sayar
  (aynı secret Go'da `RATE_LIMIT_WEB_KEYS_FILE`). Oturumlu `serverFetch` göndermez. Üretimde tanımsızsa açılışta uyarı
  (değer basılmaz). `KORO_API_INTERNAL_URL` doğrudan iç adres olmalı: Traefik üzerinden giden istekte Go anahtarı yok sayar.
- **Kesintisiz kapanış** (`src/lib/shutdown.ts`): SIGTERM → `/healthz` 503 → `KORO_SHUTDOWN_DELAY_SECONDS`
  (üretimde varsayılan 15) boyunca istekler karşılanır (Traefik görevi dengeleyiciden çıkarsın) → Next yeni
  bağlantı almaz, süren istekleri bitirir, 143 ile çıkar. Next'in sinyal işleyicisi devralınıp gecikmeli çağrılır
  (`NEXT_MANUAL_SIG_HANDLE` kullanılmaz). Swarm `stop_grace_period` (koro-infra: 45 sn) gecikme + en uzun istekten
  büyük olmalı.
- **Akış (streaming) tamponlanmaz:** Traefik'te `buffering` ara katmanı yok; Next'in parçalı yanıtları anında iletilir.
- **Nesne depolama origin'i** `KORO_STORAGE_ORIGIN` (Go `S3_PRESIGN_ENDPOINT`'in origin'i, yalnız https; WEB-004):
  tarayıcı dosyayı Go'nun imzaladığı adrese doğrudan `PUT` eder, origin CSP `connect-src`'ye eklenir. Boşsa yükleme
  CSP'ye takılır; geçersiz değer açılışı durdurur (`src/instrumentation.ts`). Depolamada bu sitenin origin'i için `PUT` CORS kuralı gerekir.
- **Public medya origin'i** `KORO_PUBLIC_MEDIA_ORIGIN` (Go `S3_PUBLIC_BASE_URL`'nin origin'i, yalnız https; koro-infra
  OPS-011, BE-120): kalıcı logo/kapak adresleri (`logo_public_url`, `cover_public_url`) yalnız bu origin'deyse sayfaya ve
  OG görseline girer, origin CSP `img-src`'ye eklenir. İmzalı kısa ömürlü `logo_url`/`cover_url` hiç kullanılmaz. Boşsa
  görsel yok, üretimde açılışta uyarı; geçersiz değer açılışı durdurur.
- **Abonelikten çıkma tabanı** (WEB-037, Q-34): Go `CONSENT_UNSUBSCRIBE_BASE_URL=https://<site>/abonelikten-cik`.
  Aynı adres hem e-posta altbilgisi (GET → sayfa) hem `List-Unsubscribe-Post` (RFC 8058 POST → proxy iç yeniden yazımı
  → `/api/one-click-unsubscribe/<belirteç>` → Go `confirmUnsubscribe`). Yeni env yok; iç hedef `/api/*` altında olduğu
  için Traefik'ten dışarı açılmaz. Web, Go'ya istemcinin `X-Forwarded-For`'unu iletir (Go'nun IP başına sınırı).
- **Instagram sayfaları** (WEB-152, BE-226): Go `INGEST_INSTAGRAM_REDIRECT_URL=https://<site>/instagram-baglantisi`
  (onaydan dönüş; harfi harfine, Meta uygulamasında da aynı) ve `INGEST_INSTAGRAM_DELETION_URL=https://<site>/instagram-veri-silme`
  (veri silme açıklaması, sorgusuz; `?code=`'u Go ekler). İkisi de `?code=…` ile açılır: web'in önündeki vekil bu
  yolların (`/en/…` dahil) **sorgusunu loglamaz** (erişim logu, WAF) ve `Location` yanıt başlığını da yazmaz (web sorguyu
  303 ile adres parçasına taşır); yanıtlar `no-store`, vekil önbelleğe almaz. Web'de yeni env yok; silme sayfasındaki
  iletişim `KORO_BOT_CONTACT`'tır (boşsa satır çizilmez).
- CI imajı derler ve `scripts/docker-smoke.sh` ile bu sözleşmeyi sınar (PR'da gönderim yok).

### İmaj ve dağıtım hattı (OPS-008)

- **main push'u** (`.github/workflows/image.yml`; yalnız imajı etkileyen yollar): derle → sözleşme denemesi →
  Trivy (HIGH/CRITICAL'da durur) → SBOM (Syft, artifact) → `ghcr.io/koro-org/koro-web:<git-sha>` (latest yok) →
  cosign **anahtarsız** imza (GitHub OIDC; anahtar sırrı yok) + imzalı SBOM beyanı → `DEPLOY_ENABLED` ise
  koro-infra `deploy.yml` ile staging'e dağıtım isteği. İmaj `GIT_SHA` ile derlenir → Next `deploymentId`.
- **`v*` etiketi** (`.github/workflows/release.yml`): etiketli commit'in main'de üretilmiş imajı (yeniden derleme yok)
  çözülür, imzası doğrulanır, prod dağıtım komutu özete yazılır. Prod onayı ve dağıtım: koro-infra
  `docs/kurulum.md` §16.
- Gereken ayarlar (depo → Settings → Secrets and variables → Actions): değişken `DEPLOY_ENABLED` (`true` olana dek
  dağıtım isteği yok), `DEPLOY_APP_CLIENT_ID`, isteğe bağlı `PROD_AUTO_DISPATCH`; sır `DEPLOY_APP_PRIVATE_KEY`
  (yalnız koro-infra'da Actions: write yetkili GitHub App).

### Yayın webhook'u (Go → Next)

`POST /api/revalidate` yalnız iç ağdan erişilir (Traefik `/api/*`'ı Go'ya gönderdiği için dışarıdan ulaşılmaz) ve yine de imzalıdır:

```
X-Koro-Timestamp: <unix saniye>              (±300 sn)
X-Koro-Signature: sha256=<hex HMAC-SHA256(KORO_REVALIDATE_SECRET, "<timestamp>.<ham gövde>")>
{"tags": ["club:<slug>", "company:<slug>", "event:<slug>", "sitemap"]}
```

Gönderici Go `koro worker`'dır (koro-backend `internal/platform/webcache`, BE-106; `KORO_WEB_INTERNAL_URL`,
`KORO_REVALIDATE_SECRET[_FILE]`, sır iki tarafta aynı). Etiket adları `src/lib/cache-tags.ts`'te ve Go'dakilerle
birebirdir. Go org değişince yalnız `club:`/`company:<slug>` gönderir; bu yüzden etkinlik sayfası verisi
`eventPageTags(slug, organizer)` ile düzenleyen org'un etiketini de taşır.

## Ajanlar

Kurallar: [`AGENTS.md`](AGENTS.md) (Claude Code `CLAUDE.md` üzerinden okur).
