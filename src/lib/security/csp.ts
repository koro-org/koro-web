/**
 * İçerik Güvenlik Politikası (teknik rapor §4.3, §8.9 madde 11: `unsafe-inline` yok, `frame-ancestors 'none'`).
 * Her istekte yeni nonce (proxy.ts); Next.js render sırasında istek başlığındaki CSP'den nonce'u okuyup kendi
 * script'lerine ekler. Bu yüzden HTML sayfaları dinamik render edilir (statik HTML'de nonce olamaz).
 * Dış kaynak (nesne depolama görselleri, analitik) eklenecekse burada, adıyla eklenir.
 */
export function createNonce(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return btoa(String.fromCharCode(...bytes));
}

export function buildCsp(nonce: string, { dev = false }: { dev?: boolean } = {}): string {
  const directives: Record<string, string[]> = {
    'default-src': ["'self'"],
    // 'strict-dynamic': nonce'lu script'in yüklediği script'ler de güvenilir; 'self' eski tarayıcılar için.
    // Geliştirmede React hata yığınları için 'unsafe-eval' gerekir (üretimde yok).
    'script-src': [
      "'self'",
      `'nonce-${nonce}'`,
      "'strict-dynamic'",
      ...(dev ? ["'unsafe-eval'"] : []),
    ],
    'style-src': ["'self'", `'nonce-${nonce}'`],
    'img-src': ["'self'", 'blob:', 'data:'],
    'font-src': ["'self'"],
    // Aynı origin: /api (Go) ve realtime WebSocket ('self' ws/wss'yi de kapsar).
    'connect-src': ["'self'"],
    'object-src': ["'none'"],
    'base-uri': ["'self'"],
    'form-action': ["'self'"],
    'frame-ancestors': ["'none'"],
  };
  const parts = Object.entries(directives).map(([k, v]) => `${k} ${v.join(' ')}`);
  if (!dev) parts.push('upgrade-insecure-requests');
  return parts.join('; ');
}

/** Tüm yanıtlara eklenen sabit güvenlik başlıkları (next.config.ts `headers()`). */
export const securityHeaders: { key: string; value: string }[] = [
  { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Cross-Origin-Opener-Policy', value: 'same-origin' },
  {
    key: 'Permissions-Policy',
    value: 'camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()',
  },
];
