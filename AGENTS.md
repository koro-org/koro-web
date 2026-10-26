# Koro Web — Ajan Talimatları

Koro'nun web uygulaması (Next.js App Router, TypeScript). **SSR + ince BFF**: sayfaları sunucuda hazırlar, Go API'yi iç ağdan çağırır. Kodun tamamını AI ajanları yazar; Yusuf (web + backend sahibi) yönetir. Bu dosya her oturumda okunur; kısa tutulur.

## Durum

İskelet kurulu (issue #1 / WEB-001): rota grupları (yer tutucu sayfalar), sunucu/tarayıcı API istemcisi, Orval, next-intl (tr + en), proxy (dil + iyimser oturum yönlendirmesi + CSP nonce), sitemap/robots, imzalı yayın webhook'u, güvenlik başlıkları, Dockerfile, CI. Kimlik akışları (WEB-002): giriş + MFA, kayıt, e-posta/öğrenci doğrulama, parola sıfırlama, çıkış — stilsiz semantik HTML. Public sayfalar (WEB-003): kulüp/şirket/etkinlik ayrıntı + liste sayfaları, metadata/JSON-LD, sitemap. Öğrenci paneli 2 (WEB-005): etkinliklerim/kayıt/bilet, dinamik etkinlik kayıt formu, bildirimler, duyurular, takip/üyelik, iletişim talepleri, public sayfa eylemleri. Öğrenci paneli 1 (WEB-004): panel, profil + öğrenci profili + CV + öğrenci doğrulaması, ayarlar (hesap, güvenlik/MFA/oturumlar, bildirim tercihleri, gizlilik, izinler, şirket erişimleri, KVKK başvuruları). Koşul kabulü + QR + web anahtarı (WEB-006/007): kayıtta zorunlu kullanım koşulları kutusu, `(app)` yeniden kabul kapısı, bilet/TOTP QR'ı, `publicFetch` `X-Koro-Web-Key`. Yeni backend alanları (WEB-008): public logo/kapak, `listCompanies`, okur ilişkisi (`listMyOrgRelations`), bildirim bağlantı kataloğu + e-posta uygulama yolu yönlendirmesi, sözleşmeden yükleme kuralları. Koşul kapısı (WEB-009): 403 `consent.terms_acceptance_required` → kabul diyaloğu + bir kez yineleme, `/me/terms` sayfası. Kulüp paneli 1 + org bağlamı (WEB-010): org seçici, kulüp profili (org + katalog, logo, hassas bayrak talebi), üyeler/katılma talepleri/üye kartı, davetler, etkinlik yönetimi (oluştur/düzenle ETag'le, yayımla/iptal/sil, form oluşturucu, kayıtlar, görevliler, kapı: elle kod + sayaç + geçersiz kılma + yoklama, dışa aktarma). Kulüp paneli 2 (WEB-011): gönderiler/duyurular (oluştur/düzenle ETag'le, görseller, yayımla/sil), hedefli gönderi + kitle sayımı + dağıtım, segmentler, denetim kaydı (üniversiteyle ortak `features/audit`). Kulüp paneli 3 (WEB-012): ticaret (teklifler + onaya gönder/iptal, satışlar + teslim işareti/kanıt, sipariş satıcı görünümü, alacaklılar + bakiye + IBAN başvurusu, hakediş ödemeleri + dekont, faturalar + belge yükleme, hukuki taraf + belgeler). **Ekran tasarımı yok**; tasarım gelince eklenir (bileşen kütüphanesi: teknik rapor §4.1 → Tailwind 4 + shadcn/ui).

## Komutlar

```bash
npm install            # bağımlılıklar + API istemcisini üretir (postinstall → api:gen)
npm run dev            # geliştirme sunucusu (yalnız kullanıcı isterse; ajanlar arka planda bırakmaz)
npm run check          # tip + lint + biçim + birim testleri (iş bitmeden geçmeli)
npm run build          # üretim derlemesi (standalone)
npm run api:sync       # backend sözleşmesini (koro-backend main) indir ve istemciyi yeniden üret
npm run api:sync -- <commit|tag>   # belirli sürüm
```

**Mac yük kuralı (zorunlu, koro-files `CLAUDE.md`):** `npm install`, `npm run check`, `npm test`, `npm run build` yerelde yalnız `/Users/yusssss/Projects/koro-files/scripts/serial.sh <komut>` ile (ortak kilit, `nice -n 15`, yük < 8). Vitest tek işçiyle koşar (`vitest.config.ts`). Mümkünse CI'a güven.

## Mimari (teknik rapor §2.2, §4; backend ADR-0001/0002/0005/0006)

- **Aynı origin:** Traefik `site/api/*` → Go, gerisi → Next. CORS yok. Yerelde `next dev` `/api/v1/*`'ı `KORO_API_INTERNAL_URL`'e ters vekiller.
- **Next'te iş mantığı ve veritabanı yok; gerçek yetki her istekte Go'da** (`authz.Can`). Next yetki kararı vermez, rol çözmez, oturum doğrulamaz.
- **Oturum:** Go'nun verdiği `__Host-koro_session` (HttpOnly, opak). Next değeri okumaz/çözmez; yalnız
  - `src/proxy.ts`: varlığına bakıp korumalı gruplarda `/giris?next=…`'e **iyimser** yönlendirme,
  - `src/lib/api/server.ts`: Go'ya iletme.
- **İki istemci:**
  - `src/lib/api/server.ts` (`server-only`): `serverFetch` (gelen isteğin oturum cookie'sini iletir, `no-store`) ve `publicFetch` (cookie'siz; "use cache" + `cacheTag` ile önbelleklenebilir). Yol için Orval'ın `get…Url()` yardımcıları, tip için üretilen yanıt tipleri.
  - `src/lib/api/client.ts`: tarayıcı, aynı origin `/api`; Orval TanStack Query hook'ları bunu kullanır. Hata = `ApiError` (RFC 9457).
- **Hata metni:** `problemMessageKey()` (`src/lib/api/problems.ts`) → `errors.<code>` çevirisi, yoksa durum koduna göre genel mesaj. Kodlar `api/problems.json`'dan üretilir; olmayan kod uydurma.
- **Önbellek:** `cacheComponents: true`. Kişisel veri asla "use cache"e girmez. Public içerik değişince Go `POST /api/revalidate` (HMAC imzalı, `src/lib/revalidate.ts`) çağırır. Etiketler yalnız `src/lib/cache-tags.ts`'ten (Go `internal/platform/webcache` ile birebir); etkinlik sayfası `eventPageTags` ile düzenleyen org etiketini de taşır.
- **Dağıtım sözleşmesi (koro-infra):** `GET /healthz` (canlılık; proxy dışı), sırlar `*_FILE` ile (`src/lib/env.ts`, `src/instrumentation.ts`), SIGTERM'de boşaltma (`src/lib/shutdown.ts`). Ayrıntı README "Çalışma sözleşmesi"; değiştirirsen koro-infra stack'i ve `scripts/docker-smoke.sh` de değişir.
- **CSP:** istek başına nonce (proxy), `unsafe-inline` yok, `frame-ancestors 'none'`. Bu yüzden HTML sayfaları dinamik render edilir; statik shell'e nonce'suz inline script ekleme.
- **Formlar (tek kalıp, WEB-002):** `useApiForm(şema, varsayılanlar)` (`src/lib/forms`; react-hook-form + Orval'ın Zod şeması, kural kopyası yok; yalnız `filled`/`blankAsUndefined`) + `<ApiForm id form labels submit onSuccess>` ve `TextField`/`TextAreaField`/`SelectField`/`RadioGroup`/`CheckboxGroup`/`ChoiceGroup`/`CheckboxField`/`FileField`/`SubmitButton`/`ResultPanel`/`SavedStatus` (`src/components/forms`; PATCH gövdesi `dirtyValues`). Gönderim tarayıcıdan Orval mutation'ı (`mutateAsync`) ile aynı origin Go'ya; Server Action değil (oturum cookie'sini Go yazar, Next görmez). Çift gönderim koruması, hata özeti + odak, `errors[].location` → alan, iletiler çeviri anahtarı. Yeni form bu parçaları kullanır, yenisini yazmaz.
- **E-posta bağlantıları:** Go'nun değişmez yolları (`/auth/verify-email#token=…` …) `EMAIL_LINK_REDIRECTS` (`src/lib/routes.ts`) ile Türkçe sayfalara yönlenir; belirteç URL parçasından okunur (`useHashToken`), yalnız düğmeyle POST edilir.
- **Uygulama yolları (WEB-008):** bildirim `link_path` kataloğu sözleşmeden üretilir (`x-koro-link-paths` → `generated/link-paths.ts`, `scripts/gen-contract.mjs`); web rotasına eşleme **tek tablo** `WEB_ROUTES` (`src/lib/app-links.ts`; kataloğa yeni biçim gelince tip denetimi karar ister, `null` = web'de ekran yok). Bildirim listesi `notificationHref` (eski `/clubs/{id}` → `getClub` slug'ı), Go'nun e-postada web origin'ine eklediği uygulama yolları proxy'de 307 (`appLinkRedirect`; T-377).
- **Public sayfalar (WEB-003):** yükleyici (`features/<alan>/data.ts`: `'use cache'` + `publicFetch` + `cache-tags.ts` etiketi) yalnız izin listesiyle eşlenmiş görünüm modelini döndürür (`view.ts`; DTO önbelleğe girmez); sayfa başı `requirePublicOrg`/`requirePublicEvent` (geçersiz → `notFound`, kanonik değil → `permanentRedirect`), metadata `publicPageMetadata`, yapılandırılmış veri `<JsonLd>`. Etkinlik URL'si `/etkinlikler/<id>-<slug>`. cacheComponents kabuğu tarayıcıda durumu 200'e sabitler (yumuşak 404 + noindex); arama botları `htmlLimitedBots` ile gerçek 404/308 alır. İmzalı görsel adresleri (`logo_url`, `cover_url`) hiç okunmaz; görsel yalnız kalıcı `logo_public_url`/`cover_public_url` (BE-120), `KORO_PUBLIC_MEDIA_ORIGIN` origin'indeyse (`publicMediaUrl`), düz `<img>` `PublicImage` ile + OG görseli (mimari test). Oturum isteyen eylem yeri `SignInAction`; okurun takip/sessiz/üyelik durumu deliğin içinde `myOrgRelations` (`listMyOrgRelations`, React `cache` ile sayfa başına tek toplu çağrı; liste kartları `pageOrgIds` verir).
- **Oturumlu alan ve eylemler (WEB-005):** `(app)` sayfaları sunucuda `fetchMine` (`features/me/server/fetch.ts`: `serverFetch` + 401 → giriş, `missing` → `null`) ile okur; satır eylemi serileştirilebilir `MeAction` (`features/me/actions.ts`) + `MeActionButton` (başarıda `router.refresh()`), iki yönlü eylem `ToggleAction`, genel düğme `ActionButton` (`confirm` ile onay adımı). `Idempotency-Key` `useIdempotencyKeeper` (aynı gövde = aynı anahtar). Public sayfada oturumlu eylem önbellek dışı `<Suspense>` deliğidir (`RegistrationAction`, `OrgActions`): `hasSessionCookie()` yoksa `SignInAction`, varsa istemci bileşeni; anonim okumada görünmeyen etkinlik cookie varsa `/etkinliklerim/etkinlik/<anahtar>`'a (önbelleksiz, noindex) yönlenir. Ortak hata sınırı `(app)/error.tsx`.
- **Profil/ayarlar (WEB-004):** veri `fetchMine` ile (`missing` HTTP durumu ya da Go kodu, ör. `'students.verification_required'`); eylem sonrası `router.refresh()`. Bir sayfada birden çok imleçli liste olduğunda devamı istemcide `useCursorPages` + `LoadMore` (imleç URL'ye girmez). Yeniden doğrulama kanıtı formda baştan (`features/security/reauth.tsx`, `mfa_enabled` → parola/TOTP); Go `authz.mfa_required` → `(app)` layout'undaki `StepUpProvider` oturumu doğrulatıp isteği bir kez yineler (formda `useStepUpGuard`, formsuz eylemde `useApiAction` kendisi). MFA sırrı, kurtarma kodu, imzalı indirme adresi Orval'ın **ham** fonksiyonlarıyla (hook önbelleği yok; `features/security/secrets.test.ts` tarar). Dosya yükleme `features/files/upload.ts` (imzalı adrese doğrudan PUT, `KORO_STORAGE_ORIGIN` CSP; ön denetim sözleşmenin `x-koro-upload-rules`'undan üretilen `UPLOAD_RULES`), indirme `openSignedDownload`.
- **Koşul kabulü ve QR (WEB-007):** kullanım koşulları kutusu `TermsField` + `termsAcceptedField` (`features/consent/terms*`); `consent.terms_not_current` → metni yeniden çek, kutuyu boşalt. `getMe.terms.acceptance_required` → `(app)` layout'unda `TermsGate` içerik yerine kabul ekranı (`acceptTerms`, başarıda `router.refresh()`). QR yalnız tarayıcıda `QrCode` (`components/qr-code.tsx`, `uqr`; React SVG öğesi, CSP'ye dokunmaz); taşıyıcı bilgi (bilet) `useEphemeralRead` ile bileşen belleğinde okunur (TanStack önbelleği yok). Go'nun yazma kapısı (BE-124) 403 `consent.terms_acceptance_required` → ortak katmanda (`ApiForm` gönderimi, `useApiAction`) `useTermsGate` (`components/forms/terms-retry.ts`) kök düzendeki `TermsPromptProvider` diyaloğunu açar (sürüm `getMe.terms`'ten), kabulde istek bir kez yinelenir (aynı `Idempotency-Key`), vazgeçince hata; diyalog içi kapı kapalı (döngü yok). Go `/me/terms` → `/ayarlar/kullanim-kosullari`. `publicFetch` GET/HEAD'e `X-Koro-Web-Key` (`KORO_API_WEB_KEY(_FILE)`, BE-119); `serverFetch` asla.
- **Org panelleri (WEB-010; kulüp, sonra şirket/üniversite aynı iskeleti kullanır):**
  - Rota `(org)/<panel>/[org]/…`; panel kökü org türünden (`ORG_PANEL_PATHS`: `/kulup`, `/sirket`, `/universite`), yollar tek yerden `orgPanelPaths(kind, orgId)` (`src/lib/routes.ts`; etkinlik alt ağacı `.event(id)`). `[org]` **değişmez org kimliği** (UUID): slug değişebilir, Go'nun yönetim uçları `org_id` alır, panel noindex. Org seçici `OrgPicker` (`listMyMemberships` etkin + yönetim rolü ipucu, `managedOrgs`).
  - Bağlam `openOrgPage(params, kind)` / `loadOrgContext` (`features/org/server/context.ts`, React `cache`): `getOrg` (ETag'iyle) + `getMe.memberships`'ten rol ipucu + `mfaEnabled`/`platformAdmin`; biçim dışı kimlik/görünmeyen org 404, başka türdeki org kendi paneline yönlenir. Erişimi **engellemez**: üye olmayan da açar, karar her okumada Go'nun. Layout `OrgShell` (org adı, rol, durum uyarısı, türe göre gezinme `orgNavItems`/`ORG_NAV`; yönetim rolü yoksa yönetim öğeleri gizlenir: `showsManagement`). Rol tabloları (`MANAGER_ROLES`, `ASSIGNABLE_ROLES`, `dangerActions`) yalnız menü/düğme ipucu (`features/org/roles.ts`).
  - Sayfa okuması `guardOrgPage(async () => …)` içinde (bütün okumalar orada beklenir): Go 403 → `OrgForbidden` (kod çevirisi; `authz.mfa_required` → `StepUpRetry` → `useRequestStepUp` + `router.refresh()`), 404 → `notFound()`. `(org)` layout'u `SignedInShell` (`StepUpProvider` + `TermsGate`, `(app)` ile ortak), hata sınırı `RouteError`.
  - Sürümlü kaynak: sunucu `fetchMineVersioned` (gövde + ETag) → istemci `useEtagVersion(etag)` (`send` `If-Match` taşır, yanıt ETag'ini benimser; 412 → `StaleNotice` "güncel hâlini yükle" = `router.refresh()`, yeni ETag gelince form `key={generation}` ile güncel veriyle kurulur). Gerekçe isteyen eylem `ReasonAction` (`components/actions`), sunucu verisini yenileyen düğme `RefreshButton`, sekmeler `PathNav`, liste süzgeci `FilterNav` + `enumParam` (Go enum değerleri, Türkçe parametre `durum`/`rol`).
  - **KVKK:** üye listesi, üye kartı, kayıtlar (yanıtlar, `answers_sensitive` yalnız Go döndürürse), davet e-postaları, okutmalar sunucuda `serverFetch` (no-store) ile okunur; devam sayfaları `useCursorPages` (imleç URL'de değil); panel kodunda Orval TanStack hook'u ve "use cache" yok, eylemler ham istek fonksiyonuyla (mimari test + `secrets.test.ts`). İstemci bileşenine yalnız gösterilen alanlar verilir (kayıt satırı `toRegistrationRow`: yanıt yok). Dışa aktarma imzalı adresi yalnız tıklanınca `openSignedDownload` + `NO_STORE`.
  - Org dosyası `uploadFile`/`uploadAndAttach(file, OrgUploadPurpose, …, { orgId })`; isteğe bağlı dosya alanı `optionalFileSchema`. Etkinlik saatleri etkinliğin saat diliminde girilir (`features/events-manage/datetime.ts`); açıklama düz metin ↔ Tiptap (`description.ts`; zengin açıklama değiştirilmedikçe gönderilmez). Form oluşturucu modeli `features/form-builder/model.ts` (alan türleri sözleşmeden `FORM_FIELD_TYPES`, kayıt formuyla ortak; bilinmeyen tür/özellik korunur; yayımlanmış anahtar/seçenek kilitli).
  - İletişim (WEB-011): gönderi formu `features/posts-manage/post-form-model.ts` (alan adları gövde adları; gövde düz metin ↔ Tiptap `description.ts`; görseller `uploadImagesAndAttach`: iç içe `uploadAndAttach`, hata olursa yüklenenler silinir). Kitle sayıları yalnız Go'nun yayımlanmış tahmini (`features/outreach/estimate.ts`: "10'dan az" / "en az N"; sayım yalnız düğmeyle, günlük bütçe); kulübün kitlesi `clubMembersDefinition` (03 k16). Ticari dağıtım uygulama içine gitmez (`dispatchChannels`). Denetim kaydı `renderOrgAudit` (sayfanın `guardOrgPage`'i içinde beklenir).
  - Ticaret (WEB-012; satıcı kulüp, üniversite ve alıcı şirket aynı parçaları kullanır): yollar `orgPanelPaths(...)` içinde (`offerings`, `sales`/`sale`, `payments`/`payee`, `payouts`/`payout`, `invoices`/`invoice`, `legalParties`/`legalParty`), menü `SELLER_NAV`. **Tutar hesabı istemcide yok:** fiyat, KDV, komisyon, net pay, bakiye Go'nun kuruş alanlarıdır; biçim yalnız `src/lib/money.ts` (`formatMoney` → `tr-TR` + TRY, kuruş basamak işlemiyle, kayan nokta yok; `formatRateBp`; satıcının TL girdisi `moneyInputSchema`). Tam IBAN yalnız başvuru formunun girdisinde/gövdesinde (`features/payees/iban.ts` biçim + mod-97 ön denetimi; `Idempotency-Key` yok, otomatik doldurma kapalı); gösterim ve görünüm modelleri yalnız `iban_masked` (`toBankAccountRow`). Dekont/kanıt/fatura/belge imzalı adresi yalnız tıklanınca `openSignedDownload` + `NO_STORE` (dekont adresi `toPayoutView`'da düşer, tıklanınca `getOrgPayout` yeniden okunur). `party_document`/`bank_account_evidence`/`invoice_pdf` org adına yüklenir (`OrgUploadPurpose` artık `org_id: optional` amaçları da kapsar). Kurallar `src/commerce-architecture.test.ts`'te taranır.
- **Testler:** Vitest; bileşen testleri dosya başında `// @vitest-environment jsdom`, API taklidi MSW (`src/test/msw.ts` + Orval'ın ürettiği `*.msw.ts` işleyicileri, hata için `problem()`; `next/cache` taklidi `src/test/next-cache.ts`), çizim `renderWithProviders` (`src/test/render.tsx`).

## Klasör yapısı

```
src/
  app/[locale]/
    (public)/          # SEO'lu, kişisel veri yok: kulupler/[slug], etkinlikler/[slug], sirketler/[slug]
    (auth)/            # giris, kayit, dogrula(/ogrenci), sifre-sifirla (noindex)
    (app)/             # panel, profil, mesajlar, duyurular, etkinliklerim, bildirimler (noindex, oturum)
    (org)/             # kulup/[org]/… (WEB-010), sirket, universite panelleri (noindex, oturum)
    (admin)/admin/     # yönetim (noindex, oturum)
  app/sitemap.ts · app/robots.ts · app/api/revalidate/route.ts · app/healthz/route.ts
  instrumentation.ts   # açılış: *_FILE sırları (Next'in okudukları) + kesintisiz kapanış
  proxy.ts             # yalnız dil + iyimser oturum yönlendirmesi + CSP nonce
  i18n/                # next-intl yönlendirme/istek yapılandırması; messages/{tr,en}.json
  lib/api/             # server.ts, client.ts, http.ts, problems.ts, generated/ (git'e girmez)
  lib/forms/           # form kalıbı: useApiForm, Zod ileti anahtarları, Go hatası → alan
  components/forms/    # stilsiz form bileşenleri (ApiForm, alanlar, sonuç paneli)
  test/                # test yardımcıları (MSW, sağlayıcılarla çizim, gezinme taklidi, örnek veri)
  lib/                 # env.ts (sunucu env, zod, *_FILE), session.ts, routes.ts, revalidate.ts, cache-tags.ts,
                       # shutdown.ts, security/csp.ts
  features/<alan>/{components,hooks,actions}
  components/ui/       # tasarım sistemi bileşenleri (tasarım gelince)
api/                   # backend sözleşmesi kopyası (openapi.yaml, problems.json, SOURCE) — elle düzenleme
```

## İlgili repolar (yalnız oku, asla yazma)

- `koro-org/koro-backend` (public): Go API. Sözleşme `openapi/openapi.yaml` (OpenAPI 3.1), hata kataloğu `openapi/problems.json`.
- `koro-org/koro-mobile`: aynı sözleşmeyi aynı düzenle (`api/SOURCE`, `scripts/api-sync.sh`, Orval) tüketir; desenler tutarlı kalsın.
- `koro-org/koro-docs` (private): tasarım dokümanları, teknik rapor, ADR'ler. Terimler: `docs/CONTEXT.md`.
- Backend'de eksik bir şey gerekiyorsa koda geçici çözüm yazma; issue/ticket notuna yaz, orkestratör iletir.

## Bağlayıcı kurallar

- **Sır yok.** `NEXT_PUBLIC_*` build'e gömülür: sır, iç adres, kişisel veri bu önekle tanımlanmaz. Env yalnız `src/lib/env.ts` (`serverEnv()`) üzerinden okunur (ESLint kuralı). Yeni değişken = `.env.example`'a açıklamalı satır.
- **Yetki Go'da.** Next'te rol/izin hesaplama, kullanıcı verisi filtreleme, iş kuralı yazma. `GET /api/v1/me` capabilities yalnız menü ipucudur.
- **Kişisel veri:** öğrenci profilleri ve oturumlu tüm gruplar `noindex`; OG görsellerinde kişisel veri yok; kişisel veri URL'ye (query string) konmaz; loglara PII yazılmaz.
- **Üretilen kod elle düzenlenmez** (`src/lib/api/generated/`, `api/`). Sözleşme değişikliği = `npm run api:sync` + `api/SOURCE` commit'i.
- **Metin yok.** Kullanıcıya görünen her metin `messages/tr.json` + `en.json` anahtarıdır (tr kaynak, anahtarlar test denetler). Yol adları Türkçe.
- Bağlantılar `@/i18n/navigation`'dan (`Link`, `redirect`), `next/link` değil.
- **Sürümler sabit** (`.npmrc` `save-exact`); yeni bağımlılık eklemeden önce sor, gerekçeyi karar kaydına yaz.
- Commit: tek ticket = tek commit; mesaj `WEB-NNN: <Türkçe emir kipi özet>`, son satır `Co-Authored-By`. Push/PR/issue işlemini orkestratör yapar.
