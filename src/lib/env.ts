import 'server-only';

import { readFileSync } from 'node:fs';

import { z } from 'zod';

import { parseSentryDsn } from './error-tracking/dsn';
import { parsePublicMediaOrigin } from './security/csp';

/**
 * Sunucu tarafı ortam değişkenleri. `NEXT_PUBLIC_*` önekli değişkenler build'e gömülür; **sır ve Go'nun iç
 * adresi asla bu önekle tanımlanmaz** (teknik rapor §4.3). Değerler ilk kullanımda doğrulanır (build sırasında
 * env olmayabilir). Açıklamalar: `.env.example`.
 *
 * Sırlar üretimde Swarm secret dosyasından gelir (koro-infra): `X_FILE=/run/secrets/x` verilirse dosyanın
 * içeriği `X` olur (sondaki satır sonları kırpılır; `X` ile `X_FILE` birlikte verilemez). Go'daki
 * `config.resolveFiles` ile aynı kural.
 */
const isProduction = process.env.NODE_ENV === 'production';
const httpUrl = z.url({ protocol: /^https?$/ });
/** Üretimde zorunlu; geliştirmede/testte yerel varsayılan. */
const urlWithDevDefault = (fallback: string) =>
  isProduction ? httpUrl : httpUrl.default(fallback);

/** Boş dizgi = tanımsız (`.env` dosyasında `X=` satırı). */
const blankAsUndefined = (v: unknown) => (typeof v === 'string' && v.trim() === '' ? undefined : v);

/** Dış bağlantı adresi (Ürünlerimiz, güvenlik politikası): üretimde yalnız https, geliştirmede http de olur. */
const externalUrl = z.url({ protocol: isProduction ? /^https$/ : /^https?$/ });

/** E-posta adresi biçimi (security.txt `Contact`); `mailto:` önekiyle de verilebilir. */
const EMAIL = /^[^\s@:/]+@[^\s@:/]+\.[^\s@:/]+$/;

/**
 * `KORO_SECURITY_CONTACT` → RFC 9116 `Contact` URI'si: `mailto:` adresi ya da `https:` adresi. Çıplak e-posta adresine
 * `mailto:` eklenir. Başka şema (http, javascript …) reddedilir.
 */
export function parseSecurityContact(value: string): string | undefined {
  const v = value.trim();
  if (EMAIL.test(v)) return `mailto:${v}`;
  if (v.startsWith('mailto:') && EMAIL.test(v.slice('mailto:'.length))) return v;
  if (/^https:\/\//i.test(v) && z.url({ protocol: /^https$/ }).safeParse(v).success) return v;
  return undefined;
}

/** İletişim adresi ayarı (`parseSecurityContact` biçimi): boş = tanımsız, geçersiz değer açılışı durdurur. */
function contactUri(name: string) {
  return z.preprocess(
    blankAsUndefined,
    z
      .string()
      .optional()
      .transform((v, ctx) => {
        if (v === undefined) return undefined;
        const contact = parseSecurityContact(v);
        if (contact) return contact;
        ctx.addIssue({
          code: 'custom',
          message: `${name} e-posta, mailto: ya da https: adresi olmalı`,
        });
        return z.NEVER;
      }),
  );
}

/** Go `RATE_LIMIT_WEB_KEYS` biçimi (BE-119). */
const WEB_KEY_PATTERN = /^[A-Za-z0-9._~+/=-]{32,256}$/;

const schema = z.object({
  /** Go API'nin iç ağ adresi (ör. http://koro-api:8080). Tarayıcıya gitmez. */
  KORO_API_INTERNAL_URL: urlWithDevDefault('http://localhost:8080'),
  /** Sitenin dışarıdan görünen adresi (sitemap, robots, mutlak bağlantılar). */
  KORO_PUBLIC_SITE_URL: urlWithDevDefault('http://localhost:3000'),
  /** Go → Next yayın webhook'u (POST /api/revalidate) HMAC-SHA256 sırrı; en az 32 karakter. `_FILE` destekli. */
  KORO_REVALIDATE_SECRET: z.preprocess(
    (v) => (v === '' ? undefined : v),
    z.string().min(32).optional(),
  ),
  /**
   * koro-web'in cookie'siz önbellekli okumalarını (`publicFetch`) Go'nun ayrı `web_internal` oran sınırı kovasına
   * yazdıran paylaşılan anahtar (BE-119; Go `RATE_LIMIT_WEB_KEYS`'ten biri). Kimlik/yetki vermez. İsteğe bağlı:
   * yoksa `X-Koro-Web-Key` gönderilmez (web normal IP kovasında sayılır). `_FILE` destekli; değeri loglanmaz.
   */
  KORO_API_WEB_KEY: z.preprocess(
    (v) => (v === '' ? undefined : v),
    z
      .string()
      .regex(WEB_KEY_PATTERN, {
        error: 'KORO_API_WEB_KEY 32–256 karakter [A-Za-z0-9._~+/=-] olmalı',
      })
      .optional(),
  ),
  /**
   * Public medyanın origin'i (Go `S3_PUBLIC_BASE_URL` bununla başlar; koro-infra OPS-011). Yalnız bu origin'deki
   * kalıcı logo/kapak adresleri (`logo_public_url`, `cover_public_url`; BE-120) sayfaya girer; proxy aynı değeri CSP
   * `img-src`'ye koyar. İsteğe bağlı: yoksa public görsel gösterilmez (üretimde açılışta uyarı).
   */
  KORO_PUBLIC_MEDIA_ORIGIN: z.preprocess(
    (v) => (v === '' ? undefined : v),
    z
      .string()
      .optional()
      .transform((v, ctx) => {
        try {
          return parsePublicMediaOrigin(v, { dev: !isProduction });
        } catch (error) {
          ctx.addIssue({ code: 'custom', message: (error as Error).message });
          return z.NEVER;
        }
      }),
  ),
  /**
   * Ürünlerimiz sayfası (WEB-045, Q-38): Koala'nın adresi. Sunucuda okunur (tek imaj, çok ortam; `NEXT_PUBLIC_*`
   * değil). İsteğe bağlı: yoksa Koala bağlantısı gösterilmez. Üretimde yalnız https.
   */
  KORO_KOALA_URL: z.preprocess(blankAsUndefined, externalUrl.optional()),
  /** Koro ve Koala'nın çatı firmasının ticari unvanı (Ürünlerimiz). İsteğe bağlı: yoksa unvan satırı gösterilmez. */
  KORO_PARENT_COMPANY_NAME: z.preprocess(blankAsUndefined, z.string().trim().max(200).optional()),
  /**
   * `/.well-known/security.txt` (RFC 9116) `Contact` alanı: e-posta, `mailto:` ya da `https:` adresi. İsteğe bağlı:
   * yoksa security.txt üretilmez (404; yer tutucu iletişim yayımlanmaz). Aynı değer `/guvenlik` sayfasında (WEB-079).
   */
  KORO_SECURITY_CONTACT: contactUri('KORO_SECURITY_CONTACT'),
  /**
   * security.txt `Policy` alanı: ayrıca yayımlanmış dış politika adresi. İsteğe bağlı: yoksa `Policy` site içi
   * `/guvenlik` sayfasıdır (WEB-079); verilirse o sayfa da bu adrese bağlantı verir.
   */
  KORO_SECURITY_POLICY_URL: z.preprocess(blankAsUndefined, externalUrl.optional()),
  /**
   * KoroBot bilgi sayfasının (`/bot`, WEB-092, BE-210) iletişim adresi: toplanan kaydın kaldırılması ya da bot hakkında
   * soru için e-posta, `mailto:` ya da `https:` (`KORO_SECURITY_CONTACT` ile aynı biçim). İsteğe bağlı: yoksa sayfa
   * yalnız karttaki kaldırma isteğini ve robots.txt yolunu anlatır (yer tutucu adres yayımlanmaz).
   */
  KORO_BOT_CONTACT: contactUri('KORO_BOT_CONTACT'),
  /**
   * "Üniversiteler için" sayfasının (`/universiteler-icin`, WEB-174) "İletişime geç" adresi: e-posta, `mailto:` ya da
   * `https:` (`KORO_SECURITY_CONTACT` ile aynı biçim). İsteğe bağlı: yoksa iletişim düğmesi hiç çizilmez, sayfa
   * üniversite listesine yönlendirir (yer tutucu adres yayımlanmaz).
   */
  KORO_UNIVERSITY_CONTACT: contactUri('KORO_UNIVERSITY_CONTACT'),
  /**
   * Hata takibi (OPS-014; GlitchTip, Sentry protokolü) DSN'i: `https://<anahtar>@<host>/<proje>`. Yoksa hata takibi
   * tamamen kapalı. Alma anahtarını taşır: `_FILE` destekli, değeri loglanmaz. Yalnız sunucu (`NEXT_PUBLIC_` değil).
   */
  KORO_SENTRY_DSN: z.preprocess(
    blankAsUndefined,
    z
      .string()
      .optional()
      .transform((v, ctx) => {
        try {
          return parseSentryDsn(v, { dev: !isProduction });
        } catch (error) {
          ctx.addIssue({ code: 'custom', message: (error as Error).message });
          return z.NEVER;
        }
      }),
  ),
  /** Olayların ortam adı (`staging`, `prod`); boşsa üretimde `production`, aksi hâlde `development`. */
  KORO_SENTRY_ENVIRONMENT: z
    .preprocess(
      blankAsUndefined,
      z
        .string()
        .regex(/^[a-z0-9-]{1,32}$/, {
          error: 'KORO_SENTRY_ENVIRONMENT küçük harf, rakam ve tire (en çok 32) olmalı',
        })
        .optional(),
    )
    .transform((v) => v ?? (isProduction ? 'production' : 'development')),
  /**
   * Service worker (WEB-057, PWA): `off` → sayfalar kayıtlı service worker'ı siler, `/sw.js` 404 (acil kapatma
   * anahtarı; yeni imaj gerekmez). Varsayılan `on`.
   */
  KORO_SERVICE_WORKER: z
    .preprocess(blankAsUndefined, z.enum(['on', 'off']).default('on'))
    .transform((v) => v === 'on'),
  /**
   * Bileşen önizleme sayfası (`/bilesenler`, WEB-093): `on` → açık, `off` → 404. Varsayılan geliştirmede açık, üretim
   * derlemesinde kapalı; uçtan uca testler açar (`playwright.config.ts`: erişilebilirlik + CSP denetimi).
   */
  KORO_COMPONENT_PREVIEW: z
    .preprocess(blankAsUndefined, z.enum(['on', 'off']).default(isProduction ? 'off' : 'on'))
    .transform((v) => v === 'on'),
  /** `true` ise tüm sayfalar noindex (staging/preview). */
  KORO_NOINDEX: z
    .enum(['true', 'false'])
    .default('false')
    .transform((v) => v === 'true'),
});

export type ServerEnv = z.infer<typeof schema>;

type Env = Record<string, string | undefined>;
type ReadFile = (path: string) => string;

const readUtf8: ReadFile = (path) => readFileSync(path, 'utf8');

/** `serverEnv()`'in `_FILE` ile okuduğu sırlar (değerleri `process.env`'e yazılmaz). */
export const FILE_SECRETS = [
  'KORO_REVALIDATE_SECRET',
  'KORO_API_WEB_KEY',
  'KORO_SENTRY_DSN',
] as const;

/**
 * Next'in kendisinin `process.env`'den okuduğu sırlar: dosyadan okunup `process.env`'e konmak zorunda
 * (`applyProcessSecretFiles`, sunucu açılışında `instrumentation.ts`).
 */
export const PROCESS_FILE_SECRETS = ['NEXT_SERVER_ACTIONS_ENCRYPTION_KEY'] as const;

/** `X_FILE` → `X`. Hata mesajı yalnız değişken adını taşır (değer ve yol yok). */
export function resolveSecretFiles(
  env: Env,
  keys: readonly string[],
  readFile: ReadFile = readUtf8,
): Env {
  const out: Env = { ...env };
  for (const key of keys) {
    const path = env[`${key}_FILE`];
    if (!path) continue;
    if (env[key]) throw new Error(`env: ${key} ve ${key}_FILE birlikte verilemez`);
    let content: string;
    try {
      content = readFile(path);
    } catch {
      throw new Error(`env: ${key}_FILE okunamadı`);
    }
    out[key] = content.replace(/[\r\n]+$/, '');
  }
  return out;
}

let cached: ServerEnv | undefined;

export function serverEnv(): ServerEnv {
  cached ??= schema.parse(resolveSecretFiles(process.env, FILE_SECRETS));
  return cached;
}

/** Yalnız testlerde: önbelleği sıfırlar. */
export function resetServerEnvForTests() {
  cached = undefined;
}

/**
 * `PROCESS_FILE_SECRETS` için `X_FILE` verilmişse içeriği `process.env.X`'e koyar. Next isteği işlemeden önce
 * bir kez çağrılır (`instrumentation.ts` → `register`). Okunamayan dosya açılışı durdurur (Go gibi hızlı hata).
 */
export function applyProcessSecretFiles(readFile: ReadFile = readUtf8): void {
  const resolved = resolveSecretFiles(process.env, PROCESS_FILE_SECRETS, readFile);
  for (const key of PROCESS_FILE_SECRETS) {
    const value = resolved[key];
    if (value !== undefined) process.env[key] = value;
  }
}

/**
 * Açılış uyarısı (BE-119): üretim derlemesinde (staging/prod) `KORO_API_WEB_KEY` ya da `_FILE` yoksa public sayfa
 * okumaları Go'da web'in tek IP kovasına düşer (oran sınırı riski). Açılışı durdurmaz; ileti değer ya da yol taşımaz.
 */
export function webKeyStartupWarning(
  env: Env = process.env,
  production: boolean = isProduction,
): string | undefined {
  if (!production || env.KORO_API_WEB_KEY || env.KORO_API_WEB_KEY_FILE) return undefined;
  return 'env: KORO_API_WEB_KEY tanımsız; public okumalar Go web_internal kovası yerine IP kovasında sayılır (BE-119)';
}

/**
 * Açılış uyarısı (BE-120): üretim derlemesinde `KORO_PUBLIC_MEDIA_ORIGIN` yoksa public logo/kapak görselleri hiç
 * gösterilmez (CSP de yüklemez). Açılışı durdurmaz.
 */
export function publicMediaStartupWarning(
  env: Env = process.env,
  production: boolean = isProduction,
): string | undefined {
  if (!production || env.KORO_PUBLIC_MEDIA_ORIGIN) return undefined;
  return 'env: KORO_PUBLIC_MEDIA_ORIGIN tanımsız; public logo/kapak görselleri gösterilmez (BE-120)';
}

/**
 * Açılış uyarısı (OPS-014): üretim derlemesinde `KORO_SENTRY_DSN` ya da `_FILE` yoksa sunucu hataları yalnız loglanır,
 * hata takibine gitmez. Açılışı durdurmaz.
 */
export function errorTrackingStartupWarning(
  env: Env = process.env,
  production: boolean = isProduction,
): string | undefined {
  if (!production || env.KORO_SENTRY_DSN || env.KORO_SENTRY_DSN_FILE) return undefined;
  return 'env: KORO_SENTRY_DSN tanımsız; sunucu hataları hata takibine gönderilmez (OPS-014)';
}

/** IPv4 geri döngü (127.0.0.0/8) ya da IPv6 `::1` (köşeli ayraçlı ya da değil) adres harfi. */
const LOOPBACK_IP = /^(?:127(?:\.\d{1,3}){3}|::1|\[::1\])$/;

/**
 * Açılış denetimi (OPS-015; WEB-037/WEB-048c bulgusu): üretim derlemesinde `HOSTNAME` geri döngü IP'si
 * (`127.0.0.1`, `::1`) olamaz, açılış durur. Kök neden Next'in kendisinde: proxy'ye verilen istek adresini Next
 * `NextURL` ile kurar ve geri döngü IP'sini `localhost`'a çevirir; yönlendiricinin karşılaştırdığı adres ise
 * `HOSTNAME`'in kendisiyle kalır (`http://127.0.0.1:3000`). Origin'ler tutmadığı için next-intl'in dil yeniden
 * yazması (`/` → `/tr`) **dış** yeniden yazım sayılır: Next isteği `localhost`'a vekil olarak gönderir → 307 döngüsü;
 * `X-Forwarded-Proto: https` ile `https://localhost:3000`'e TLS denenir → 500. `X-Forwarded-Host` bu yolu
 * değiştirmez. `0.0.0.0` (imaj ve koro-infra), `localhost` ya da tanımsız `HOSTNAME`'de iki adres aynıdır.
 */
export function listenHostnameError(
  env: Env = process.env,
  production: boolean = isProduction,
): string | undefined {
  const hostname = env.HOSTNAME?.trim();
  if (!production || !hostname || !LOOPBACK_IP.test(hostname)) return undefined;
  return `env: HOSTNAME=${hostname} geri döngü IP'si; Next dil yeniden yazımını dış adres sayar (307 döngüsü / 500). 0.0.0.0 ya da localhost kullanın (OPS-015)`;
}

/** Açılışta basılan uyarılar (`instrumentation.ts`); her biri yalnız değişken adını taşır. */
export function startupWarnings(
  env: Env = process.env,
  production: boolean = isProduction,
): string[] {
  return [
    webKeyStartupWarning(env, production),
    publicMediaStartupWarning(env, production),
    errorTrackingStartupWarning(env, production),
  ].filter((w): w is string => w !== undefined);
}

/** Varsayılan boşaltma gecikmesi: üretimde 15 sn (koro-infra stop_grace_period'u buna göre), aksi hâlde 0. */
export const DEFAULT_SHUTDOWN_DELAY_SECONDS = isProduction ? 15 : 0;

/**
 * SIGTERM'den sonra `/healthz` 503 dönerken isteklere hizmetin sürdüğü saniye (`KORO_SHUTDOWN_DELAY_SECONDS`,
 * 0–60). Diğer değişkenlerden bağımsız okunur: açılışta ve sinyal anında `serverEnv()`'in hatası buna yansımaz.
 */
export function shutdownDelaySeconds(env: Env = process.env): number {
  const raw = env.KORO_SHUTDOWN_DELAY_SECONDS;
  if (raw === undefined || raw === '') return DEFAULT_SHUTDOWN_DELAY_SECONDS;
  const n = Number(raw);
  if (!Number.isInteger(n) || n < 0 || n > 60) {
    throw new Error('env: KORO_SHUTDOWN_DELAY_SECONDS 0 ile 60 arasında tam sayı olmalı');
  }
  return n;
}
