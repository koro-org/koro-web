import 'server-only';

import type { Metadata } from 'next';

import { getPathname } from '@/i18n/navigation';
import { type Locale, routing } from '@/i18n/routing';
import { type ServerEnv, serverEnv } from '@/lib/env';

/**
 * Public sayfaların SEO ortakları: mutlak kanonik adres, dil alternatifleri, Open Graph, robots ve JSON-LD.
 * OG görseli yalnız kalıcı public medya adresidir (`logo_public_url`/`cover_public_url`, BE-120; `publicMediaUrl`):
 * Go'nun imzalı `logo_url`/`cover_url` değerleri ≤ 5 dk geçerlidir, önbellekte ve paylaşım önizlemesinde bayatlar.
 */
type SeoEnv = Pick<ServerEnv, 'KORO_PUBLIC_SITE_URL' | 'KORO_NOINDEX'>;

/** Dil öneksiz yolun (`/kulupler/x`) o dildeki mutlak adresi (`https://site/en/kulupler/x`). */
export function absoluteUrl(path: string, locale: Locale, siteUrl: string): string {
  return new URL(getPathname({ href: path, locale }), siteUrl).toString();
}

/** hreflang alternatifleri (+ `x-default` = varsayılan dil). */
export function languageAlternates(path: string, siteUrl: string): Record<string, string> {
  const entries = routing.locales.map((l) => [l, absoluteUrl(path, l, siteUrl)] as const);
  return {
    ...Object.fromEntries(entries),
    'x-default': absoluteUrl(path, routing.defaultLocale, siteUrl),
  };
}

const OG_LOCALE: Record<Locale, string> = { tr: 'tr_TR', en: 'en_US' };

export type PublicPageMeta = {
  /** Dil öneksiz kanonik yol. */
  path: string;
  locale: Locale;
  title: string;
  description?: string;
  siteName: string;
  /** `false`: sayfa açılır ama dizine girmez (askıdaki org, imleçli ya da süzgeçli liste sayfası). */
  indexable?: boolean;
  /** OG/Twitter görseli: kalıcı public medya adresi; `cover` geniş kart, `logo` küçük kart. Yoksa görsel yok. */
  image?: { url: string; kind: 'logo' | 'cover' };
};

/** Public sayfa metadata'sı (başlık, açıklama, canonical, hreflang, OG, Twitter, robots). Saf; env enjekte edilir. */
export function publicPageMetadata(page: PublicPageMeta, env: SeoEnv = serverEnv()): Metadata {
  const canonical = absoluteUrl(page.path, page.locale, env.KORO_PUBLIC_SITE_URL);
  const indexable = (page.indexable ?? true) && !env.KORO_NOINDEX;
  return {
    title: page.title,
    description: page.description,
    alternates: {
      canonical,
      languages: languageAlternates(page.path, env.KORO_PUBLIC_SITE_URL),
    },
    openGraph: {
      type: 'website',
      url: canonical,
      title: page.title,
      description: page.description,
      siteName: page.siteName,
      locale: OG_LOCALE[page.locale],
      ...(page.image ? { images: [{ url: page.image.url, alt: page.title }] } : {}),
    },
    twitter: {
      card: page.image?.kind === 'cover' ? 'summary_large_image' : 'summary',
      title: page.title,
      description: page.description,
      ...(page.image ? { images: [page.image.url] } : {}),
    },
    robots: { index: indexable, follow: true },
  };
}

/**
 * JSON-LD'yi `<script type="application/ld+json">` içine güvenle yazılacak metne çevirir: `<` → `<`
 * (`</script>` kaçışını önler; Next JSON-LD kılavuzu), U+2028/2029 da kaçırılır. `undefined` alanlar düşer.
 */
export function serializeJsonLd(data: object): string {
  return JSON.stringify(data)
    .replace(/</g, '\\u003c')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

export function siteUrl(): string {
  return serverEnv().KORO_PUBLIC_SITE_URL;
}
