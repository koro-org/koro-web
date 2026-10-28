import type { NextConfig } from 'next';
import createNextIntlPlugin from 'next-intl/plugin';

import { UNSUBSCRIBE_HEADER_RULES, UNSUBSCRIBE_LOG_IGNORE } from './src/features/unsubscribe/link';
import { htmlLimitedBots } from './src/lib/html-limited-bots';
import { EMAIL_LINK_REDIRECTS } from './src/lib/routes';
import { securityHeaders } from './src/lib/security/csp';

const withNextIntl = createNextIntlPlugin('./src/i18n/request.ts');

const devApiTarget = process.env.KORO_API_INTERNAL_URL ?? 'http://localhost:8080';

const nextConfig: NextConfig = {
  // Tek container, `node server.js` (Dockerfile). Dağıtım: OPS-006.
  output: 'standalone',
  // Teknik rapor §4.1: yeni projede baştan açık. Public veriler "use cache" + cacheTag ile önbelleklenir.
  cacheComponents: true,
  // Sürüm kayması koruması (Next self-hosting): istemci her istekte bu kimliği yollar; sunucudaki sürüm
  // farklıysa gezinme tam sayfa yüklemesine döner. Değer imaj derlemesinde git SHA'sı (Dockerfile GIT_SHA).
  deploymentId: process.env.KORO_DEPLOYMENT_ID || undefined,
  // Googlebot da gerçek 404/308 alsın (cacheComponents kabuğu durumu 200'e sabitler; WEB-003).
  htmlLimitedBots,
  poweredByHeader: false,
  reactStrictMode: true,
  typedRoutes: false,
  experimental: {
    // Yerel Mac yük kuralı: `KORO_BUILD_CPUS=1 npm run build` ile tek işçi (CI'da boş → Next varsayılanı).
    cpus: Number(process.env.KORO_BUILD_CPUS) || undefined,
  },
  // Abonelikten çıkma yolunda belirteç var (WEB-037): sonraki kurallar (sayfa + tek tık iç hedefi) Referrer-Policy'yi
  // `no-referrer`'a çevirir, önbellek ve dizin kapalı. `next dev`'in istek logu bu yolları yazmaz (üretim sunucusu
  // istek logu tutmaz).
  async headers() {
    return [{ source: '/:path*', headers: securityHeaders }, ...UNSUBSCRIBE_HEADER_RULES];
  },
  logging: { incomingRequests: { ignore: UNSUBSCRIBE_LOG_IGNORE } },
  // Go'nun e-posta bağlantıları (`/auth/verify-email#token=…` …) → Türkçe sayfalar. Geçici (307): hedef sayfa
  // adı değişebilir, kaynak yol değişmez. Tarayıcı `#token=…` parçasını yönlendirmede korur.
  async redirects() {
    return EMAIL_LINK_REDIRECTS.map(({ source, destination }) => ({
      source,
      destination,
      permanent: false,
    }));
  },
  // Üretimde `/api/*` → Go yönlendirmesini Traefik yapar (teknik rapor §2.2). Yerelde Traefik olmadığı için
  // yalnız `next dev`'de Go'ya ters vekil; aynı origin korunur, cookie ve CSRF davranışı üretimle aynı kalır.
  async rewrites() {
    if (process.env.NODE_ENV !== 'development') return [];
    return [{ source: '/api/v1/:path*', destination: `${devApiTarget}/api/v1/:path*` }];
  },
};

export default withNextIntl(nextConfig);
