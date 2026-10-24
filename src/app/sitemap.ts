import type { MetadataRoute } from 'next';
import { connection } from 'next/server';

import { routing } from '@/i18n/routing';
import { serverEnv } from '@/lib/env';

/**
 * Yalnız public sayfalar. Kulüp/etkinlik/şirket listeleri tasarımla birlikte cookie'siz `publicFetch` +
 * "use cache" + cacheTag(SITEMAP_TAG) (`@/lib/cache-tags`) ile eklenecek (Go yayın webhook'u tag'i geçersiz kılar).
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  await connection();
  const base = serverEnv().KORO_PUBLIC_SITE_URL;
  const href = (locale: string) =>
    new URL(locale === routing.defaultLocale ? '/' : `/${locale}`, base).toString();
  return [
    {
      url: href(routing.defaultLocale),
      alternates: { languages: Object.fromEntries(routing.locales.map((l) => [l, href(l)])) },
    },
  ];
}
