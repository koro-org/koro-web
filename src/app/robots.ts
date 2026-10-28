import type { MetadataRoute } from 'next';
import { connection } from 'next/server';

import { routing } from '@/i18n/routing';
import { serverEnv } from '@/lib/env';
import { AUTH_PATHS, PROTECTED_PREFIXES, UNSUBSCRIBE_PATH } from '@/lib/routes';

/**
 * Korumalı gruplar, giriş sayfaları ve abonelikten çıkma bağlantıları (WEB-037) taranmaz (öğrenci profilleri her
 * zaman noindex; teknik rapor §4.3).
 * Staging/preview: `KORO_NOINDEX=true` → tamamen kapalı. Env çalışma zamanında okunur (tek imaj, çok ortam).
 */
export default async function robots(): Promise<MetadataRoute.Robots> {
  await connection();
  const env = serverEnv();
  if (env.KORO_NOINDEX) return { rules: { userAgent: '*', disallow: '/' } };

  const prefixes = [
    '',
    ...routing.locales.filter((l) => l !== routing.defaultLocale).map((l) => `/${l}`),
  ];
  const privatePaths = [...PROTECTED_PREFIXES, ...AUTH_PATHS, UNSUBSCRIBE_PATH];
  return {
    rules: {
      userAgent: '*',
      allow: '/',
      disallow: prefixes.flatMap((p) => privatePaths.map((path) => `${p}${path}`)),
    },
    sitemap: new URL('/sitemap.xml', env.KORO_PUBLIC_SITE_URL).toString(),
  };
}
