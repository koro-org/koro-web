import type { NextConfig } from 'next';
import createNextIntlPlugin from 'next-intl/plugin';

import { INSTAGRAM_HEADER_RULES } from './src/features/instagram/proxy-rules';
import { UNSUBSCRIBE_HEADER_RULES } from './src/features/unsubscribe/link';
import { htmlLimitedBots } from './src/lib/html-limited-bots';
import { REQUEST_LOG_IGNORE } from './src/lib/request-log';
import { routing } from './src/i18n/routing';
import { EMAIL_LINK_REDIRECTS, MOVED_PATHS } from './src/lib/routes';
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
  // cacheComponents boş PPR kabuğuyla durumu 200'e sabitler. Bu listedekiler kabuğu atlar ve gerçek 404/308 alır:
  // Next'in botları + Googlebot (WEB-003) + proxy'nin belge isteklerine eklediği `KoroDocumentRender` işareti
  // (WEB-185; tarayıcı da gerçek durum kodu alır). Ayrıntı ve kurallar `src/lib/html-limited-bots.ts`.
  htmlLimitedBots,
  poweredByHeader: false,
  // `next dev` bir AI ajanı görünce kök `AGENTS.md`'ye kendi yönetilen bloğunu yazıyor (WEB-051); ajan talimatları
  // elle yazılır, Next sürümüne özgü belgeler gerekirse `node_modules/next/dist/docs/`'tan okunur.
  agentRules: false,
  reactStrictMode: true,
  typedRoutes: false,
  experimental: {
    // Yerel Mac yük kuralı: `KORO_BUILD_CPUS=1 npm run build` ile tek işçi (CI'da boş → Next varsayılanı).
    cpus: Number(process.env.KORO_BUILD_CPUS) || undefined,
    // Anında gezinme denetimi yalnız `instant` yazan bölümlerde (WEB-051). Varsayılan ('warning') `next dev`'de her
    // sayfayı denetler ve hepsine "runtime/uncached data during prerendering or a navigation" yazar: HTML sayfaları
    // CSP nonce'u için bilerek istek anında çizilir ve sayfa okumaları `<Suspense>` dışında beklenir (kök layout
    // `instant = false`, `connection()`). Derleme ve üretim davranışı değişmez; yükleme ekranı tasarlanan bir sayfa
    // `export const instant = true` + `<Suspense>`/`loading.tsx` ile denetime katılır.
    instantInsights: { validationLevel: 'manual-warning' },
  },
  // Abonelikten çıkma yolunda belirteç var (WEB-037): sonraki kurallar (sayfa + tek tık iç hedefi) Referrer-Policy'yi
  // `no-referrer`'a çevirir, önbellek ve dizin kapalı. `next dev`'in istek logu bu yolları ve hassas adlı sorgu
  // parametresi taşıyan adresleri (WEB-051: `?password=…`; proxy bunları 303 ile temizler) yazmaz (üretim sunucusu
  // istek logu tutmaz).
  async headers() {
    return [
      { source: '/:path*', headers: securityHeaders },
      ...UNSUBSCRIBE_HEADER_RULES,
      // Instagram onayından dönüş ve veri silme açıklaması (WEB-152): adres kod taşıyarak gelir.
      ...INSTAGRAM_HEADER_RULES,
    ];
  },
  logging: { incomingRequests: { ignore: REQUEST_LOG_IGNORE } },
  // Go'nun e-posta bağlantıları (`/auth/verify-email#token=…` …) → Türkçe sayfalar. Geçici (307): hedef sayfa
  // adı değişebilir, kaynak yol değişmez. Tarayıcı `#token=…` parçasını yönlendirmede korur.
  async redirects() {
    // Taşınan sayfalar (07 §3): kalıcı (308), öneksiz varsayılan dil ve her dil öneki; sorgu dizesini Next korur.
    const prefixed = routing.locales.filter((locale) => locale !== routing.defaultLocale).join('|');
    return [
      ...EMAIL_LINK_REDIRECTS.map(({ source, destination }) => ({
        source,
        destination,
        permanent: false,
      })),
      ...MOVED_PATHS.flatMap(({ source, destination }) => [
        { source, destination, permanent: true },
        {
          source: `/:locale(${prefixed})${source}`,
          destination: `/:locale${destination}`,
          permanent: true,
        },
      ]),
    ];
  },
  // Üretimde `/api/*` → Go yönlendirmesini Traefik yapar (teknik rapor §2.2). Yerelde Traefik olmadığı için
  // yalnız `next dev`'de Go'ya ters vekil; aynı origin korunur, cookie ve CSRF davranışı üretimle aynı kalır.
  async rewrites() {
    if (process.env.NODE_ENV !== 'development') return [];
    return [{ source: '/api/v1/:path*', destination: `${devApiTarget}/api/v1/:path*` }];
  },
};

export default withNextIntl(nextConfig);
