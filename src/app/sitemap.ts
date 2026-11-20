import type { MetadataRoute } from 'next';
import { connection } from 'next/server';

import { BOT_PATH } from '@/features/bot/view';
import { DISCLOSURE_PATH, disclosureView } from '@/features/disclosure/view';
import { LEGAL_PATHS } from '@/features/legal/paths';
import { PRODUCTS_PATH } from '@/features/products/view';
import { loadSitemapPaths } from '@/features/public/sitemap';
import { absoluteUrl, languageAlternates } from '@/features/public/seo';
import { routing } from '@/i18n/routing';
import { serverEnv } from '@/lib/env';

/**
 * Yalnız public sayfalar: ana sayfa, Ürünlerimiz (WEB-045), hukuki metinler (WEB-073), sorumlu ifşa (WEB-079, ayarlıysa), KoroBot bilgi sayfası (WEB-092), kulüp/şirket/etkinlik/üniversite listeleri ve ayrıntıları. Veri cookie'siz `publicFetch`
 * + "use cache" + `cacheTag(SITEMAP_TAG)` (`@/features/public/sitemap`); Go yayın webhook'u etiketi geçersiz kılar.
 * Her URL varsayılan dildedir, diğer diller `alternates` ile.
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  await connection();
  const env = serverEnv();
  const base = env.KORO_PUBLIC_SITE_URL;
  // Sorumlu ifşa sayfası yalnız iletişim adresi ayarlıyken dizine açık (WEB-079); noindex sayfa haritaya girmez.
  const disclosure = disclosureView(env).contact ? [DISCLOSURE_PATH] : [];
  const paths = [
    '/',
    PRODUCTS_PATH,
    ...Object.values(LEGAL_PATHS),
    ...disclosure,
    BOT_PATH,
    ...(await loadSitemapPaths()),
  ];
  return paths.map((path) => ({
    url: absoluteUrl(path, routing.defaultLocale, base),
    alternates: { languages: languageAlternates(path, base) },
  }));
}
