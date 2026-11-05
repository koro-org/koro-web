import type { MetadataRoute } from 'next';

import { type Locale, routing } from '../../i18n/routing';
import { ICON_FILES, pwaPath } from './files';
import { PWA_COLORS } from './theme';

/** `pwa` ad alanının metinleri (`messages/<dil>.json`; `server.ts` çevirmenle doldurur). */
export type PwaTexts = {
  name: string;
  shortName: string;
  description: string;
  offline: { title: string; heading: string; body: string; retry: string };
};

/** Dilin ana sayfası (`localePrefix: 'as-needed'`: varsayılan dil öneksiz). */
export const localeHome = (locale: Locale) =>
  locale === routing.defaultLocale ? '/' : `/${locale}`;

/**
 * Web uygulaması manifesti (W3C Web App Manifest; Next `MetadataRoute.Manifest` tipi). Dil başına bir dosya: ad,
 * açıklama, `lang` ve başlangıç adresi dile göre; `id` ikisinde de aynı (tek kurulu uygulama). Renkler tema
 * token'larından (`theme.ts`). Kapsam `/`: `/api/*` uygulama içinde açılsa da service worker ona dokunmaz.
 */
export function buildManifest(locale: Locale, texts: PwaTexts): MetadataRoute.Manifest {
  return {
    id: '/',
    name: texts.name,
    short_name: texts.shortName,
    description: texts.description,
    lang: locale,
    dir: 'ltr',
    start_url: localeHome(locale),
    scope: '/',
    display: 'standalone',
    orientation: 'any',
    theme_color: PWA_COLORS.light.theme,
    background_color: PWA_COLORS.light.background,
    categories: ['education', 'social'],
    prefer_related_applications: false,
    icons: Object.entries(ICON_FILES)
      .filter(([name]) => name !== 'apple-touch-icon.png')
      .map(([name, icon]) => ({
        src: pwaPath(name),
        sizes: `${icon.size}x${icon.size}`,
        type: 'image/png',
        purpose: icon.purpose,
      })),
  };
}
