import type { MetadataRoute } from 'next';
import { connection } from 'next/server';

import { LEGAL_PATHS } from '@/features/legal/paths';
import { PRODUCTS_PATH } from '@/features/products/view';
import { loadSitemapPaths } from '@/features/public/sitemap';
import { absoluteUrl, languageAlternates } from '@/features/public/seo';
import { routing } from '@/i18n/routing';
import { serverEnv } from '@/lib/env';

/**
 * Yalnız public sayfalar: ana sayfa, Ürünlerimiz (WEB-045), hukuki metinler (WEB-073), kulüp/şirket/etkinlik/üniversite listeleri ve ayrıntıları. Veri cookie'siz `publicFetch`
 * + "use cache" + `cacheTag(SITEMAP_TAG)` (`@/features/public/sitemap`); Go yayın webhook'u etiketi geçersiz kılar.
 * Her URL varsayılan dildedir, diğer diller `alternates` ile.
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  await connection();
  const base = serverEnv().KORO_PUBLIC_SITE_URL;
  const paths = ['/', PRODUCTS_PATH, ...Object.values(LEGAL_PATHS), ...(await loadSitemapPaths())];
  return paths.map((path) => ({
    url: absoluteUrl(path, routing.defaultLocale, base),
    alternates: { languages: languageAlternates(path, base) },
  }));
}
