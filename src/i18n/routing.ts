import { defineRouting } from 'next-intl/routing';

/**
 * Diller: Türkçe (varsayılan, öneksiz: `/giris`) + İngilizce (`/en/giris`). Yol adları şimdilik iki dilde de
 * Türkçe; çevrilmiş yollar (`pathnames`) tasarım netleşince eklenir.
 */
export const routing = defineRouting({
  locales: ['tr', 'en'],
  defaultLocale: 'tr',
  localePrefix: 'as-needed',
});

export type Locale = (typeof routing.locales)[number];
