/**
 * Sentry protokolü DSN'i (GlitchTip ya da Sentry; OPS-014): `https://<public key>@<host>[/<yol>]/<proje>`.
 * Olay zarfı `<şema>://<host>[/<yol>]/api/<proje>/envelope/` adresine gönderilir. DSN alma anahtarını taşır:
 * hata iletisi yalnız değişken adını içerir, değeri asla. Boş → `undefined` (hata takibi kapalı).
 */
export type SentryDsn = {
  /** Olay zarfının POST edildiği adres. */
  envelopeUrl: string;
  /** `X-Sentry-Auth` başlığındaki `sentry_key`. */
  publicKey: string;
};

const NAME = 'KORO_SENTRY_DSN';

export function parseSentryDsn(
  value: string | undefined,
  { dev = false }: { dev?: boolean } = {},
): SentryDsn | undefined {
  if (!value) return undefined;
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error(`env: ${NAME} geçerli bir DSN olmalı`);
  }
  const protocols = dev ? ['https:', 'http:'] : ['https:'];
  const segments = url.pathname.split('/').filter(Boolean);
  const project = segments.pop();
  if (
    !protocols.includes(url.protocol) ||
    !url.username ||
    url.password ||
    url.search ||
    url.hash ||
    !project ||
    !/^\d+$/.test(project)
  ) {
    throw new Error(
      `env: ${NAME} ${dev ? 'http(s)' : 'https'}://<anahtar>@<host>/<proje numarası> biçiminde olmalı`,
    );
  }
  const prefix = segments.length ? `/${segments.join('/')}` : '';
  return {
    envelopeUrl: `${url.protocol}//${url.host}${prefix}/api/${project}/envelope/`,
    publicKey: decodeURIComponent(url.username),
  };
}
