/**
 * Hata olayı temizleyicisi (OPS-014, KVKK). Hata takibine kişisel veri, istek gövdesi, çerez, yetki başlığı, sorgu
 * dizesi ve abonelik/oturum belirteci girmez. İki katman:
 *  1. `buildErrorEvent` (report.ts) olayı yalnız güvenli alanlardan kurar: rota ŞABLONU (`[token]`), yöntem, hata adı
 *     ve iletisi, yığın; istek yolu, başlıklar ve çerezler hiç okunmaz.
 *  2. `scrubEvent` (Sentry SDK'larındaki `beforeSend` karşılığı) gönderimden hemen önce her olaya uygulanır: istek,
 *     kullanıcı (kimlik dışı), breadcrumb ve ek alanları atar; serbest metinleri `scrubText`'ten geçirir.
 * Go tarafındaki karşılığı: koro-backend `internal/platform/errtrack` (scrubEvent + obs.Scrub).
 */

export const REDACTED = '[REDACTED]';

/** Belirteç taşıyan yollar (abonelikten çıkma: WEB-013, BE-062); bir sonraki kesim belirteçtir. */
const TOKEN_PATH =
  /\/(abonelikten-cik|one-click-unsubscribe|unsubscribe-links|unsubscribe)\/[^/?#\s"']+/gi;

const RULES: [RegExp, string | ((m: string, ...g: string[]) => string)][] = [
  [/\bbearer\s+[A-Za-z0-9._~+/=-]+/gi, `Bearer ${REDACTED}`],
  [
    /\b(__Host-koro_session|koro_session|koro_csrf|[A-Za-z_]*session[A-Za-z_]*)=[^;\s"',&]+/gi,
    `$1=${REDACTED}`,
  ],
  [
    /\b((?:access_|refresh_|session_|reset_)?token|password|passwd|secret|api_key|otp|key)=[^&\s"',;]+/gi,
    `$1=${REDACTED}`,
  ],
  [
    /"((?:access_|refresh_|session_|reset_)?token|password|passwd|secret|api_key)"\s*:\s*"(?:[^"\\]|\\.)*"/gi,
    `"$1":"${REDACTED}"`,
  ],
  [TOKEN_PATH, (_m, seg: string) => `/${seg}/[token]`],
  // Sorgu dizesi hiçbir zaman gitmez (kişisel veri URL'ye konmasa da).
  [/(https?:\/\/[^\s"'?#]+|\/[^\s"'?#]*)\?[^\s"'#]*/g, `$1?${REDACTED}`],
  [/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, '[email]'],
  [/\bTR\d{2}(?:\s?\d{4}){5}\s?\d{2}\b/gi, '[iban]'],
  [/\b[1-9]\d{10}\b/g, '[tckn]'],
  [/(?:(?:\+90|0090|0)[\s.-]?)?\(?5\d{2}\)?[\s.-]?\d{3}[\s.-]?\d{2}[\s.-]?\d{2}\b/g, '[phone]'],
  // Uzun opak değerler (belirteç, oturum kimliği, UUID): 24+ karakterlik [A-Za-z0-9_-] dizileri.
  [/\b[A-Za-z0-9_-]{24,}\b/g, '[token]'],
];

/** Serbest metindeki kişisel veriyi ve kimlik bilgilerini maskeler. */
export function scrubText(value: string): string {
  let out = value;
  for (const [re, replacement] of RULES) {
    out = out.replace(re, replacement as string);
  }
  return out;
}

/** Rota/yol: belirteç kesimleri ve sorgu dizesi atılır. */
export function scrubPath(path: string): string {
  return scrubText(path.split(/[?#]/, 1)[0] ?? '');
}

type Frame = {
  filename?: string;
  function?: string;
  lineno?: number;
  colno?: number;
  [k: string]: unknown;
};
type Exception = {
  type?: string;
  value?: string;
  stacktrace?: { frames?: Frame[] };
  [k: string]: unknown;
};

/** Sentry olay şemasının kullandığımız alt kümesi (fazla alanlar `scrubEvent`'te atılır). */
export type ErrorEvent = {
  event_id: string;
  timestamp: number;
  platform: string;
  level: 'error' | 'fatal';
  logger?: string;
  server_name?: string;
  environment?: string;
  release?: string;
  transaction?: string;
  message?: string;
  tags?: Record<string, string>;
  contexts?: Record<string, Record<string, unknown>>;
  exception?: { values: Exception[] };
  user?: { id?: string; [k: string]: unknown };
  request?: unknown;
  breadcrumbs?: unknown;
  extra?: unknown;
  [k: string]: unknown;
};

/** Değeri hiç gönderilmeyen anahtarlar (etiket ve bağlam alanlarında). */
const DROPPED_KEY =
  /^(ip|ip_address|client_ip|user_agent|ua|url|uri|path|query|query_string|body|data|headers?|cookies?|authorization|email|phone|iban|tckn|name|username)$/i;

/**
 * `beforeSend`: gönderilen her olayın son kapısı. Olayı kim kurmuş olursa olsun istek, breadcrumb, ek alanlar ve
 * kullanıcı (kimlik dışı) atılır; ileti, istisna değerleri, etiketler, bağlamlar ve işlem adı maskelenir; yığın
 * çerçevelerinden yerel değişkenler ve kaynak satırları atılır.
 */
export function scrubEvent(event: ErrorEvent): ErrorEvent {
  const out: ErrorEvent = { ...event };
  delete out.request;
  delete out.breadcrumbs;
  delete out.extra;
  if (out.user) {
    out.user = out.user.id ? { id: String(out.user.id) } : undefined;
    if (!out.user) delete out.user;
  }
  if (out.message !== undefined) out.message = scrubText(out.message);
  if (out.transaction !== undefined) out.transaction = scrubPath(out.transaction);
  if (out.tags) out.tags = scrubRecord(out.tags) as Record<string, string>;
  if (out.contexts) {
    out.contexts = Object.fromEntries(
      Object.entries(out.contexts).map(([name, ctx]) => [name, scrubRecord(ctx)]),
    );
  }
  if (out.exception) {
    out.exception = {
      values: out.exception.values.map((ex) => ({
        type: ex.type === undefined ? undefined : scrubText(ex.type),
        value: ex.value === undefined ? undefined : scrubText(ex.value),
        stacktrace: ex.stacktrace && {
          frames: (ex.stacktrace.frames ?? []).map((f) => ({
            filename: f.filename === undefined ? undefined : scrubPath(f.filename),
            function: f.function,
            lineno: f.lineno,
            colno: f.colno,
            in_app: f.in_app,
          })),
        },
      })),
    };
  }
  return out;
}

function scrubRecord(record: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(record)) {
    if (DROPPED_KEY.test(k) || /(_token|_secret|_password|token|password|secret)$/i.test(k))
      continue;
    if (typeof v === 'string') out[k] = scrubText(v);
    else if (typeof v === 'number' || typeof v === 'boolean') out[k] = v;
    else if (v && typeof v === 'object' && !Array.isArray(v))
      out[k] = scrubRecord(v as Record<string, unknown>);
  }
  return out;
}
