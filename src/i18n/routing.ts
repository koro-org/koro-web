import { defineRouting } from 'next-intl/routing';

/**
 * Dil seçiminin çerezi (WEB-223). next-intl'in varsayılanı `NEXT_LOCALE`, `Secure` yok; çerez oturumluktur ve öyle kalır.
 * Hem ara katman hem tarayıcı (dil değiştirme) bu ayarla yazar. `next dev`'de varsayılan ad: Safari `http://localhost`'ta
 * `Secure` çerezi saklamaz. Eski adı `proxy.ts` yeni ada taşır. Go bu çerezi okumaz.
 */
export const OLD_LOCALE_COOKIE = 'NEXT_LOCALE';
export const localeCookie = {
  path: '/',
  sameSite: 'lax',
  ...(process.env.NODE_ENV === 'development'
    ? { name: OLD_LOCALE_COOKIE }
    : { name: `__Host-${OLD_LOCALE_COOKIE}`, secure: true }),
} as const;

/**
 * Diller: Türkçe (varsayılan, öneksiz: `/giris`) + İngilizce (`/en/giris`). Yol adları şimdilik iki dilde de
 * Türkçe; çevrilmiş yollar (`pathnames`) tasarım netleşince eklenir.
 */
export const routing = defineRouting({
  locales: ['tr', 'en'],
  defaultLocale: 'tr',
  localePrefix: 'as-needed',
  localeCookie,
});

export type Locale = (typeof routing.locales)[number];

/** Dilin yol öneki (`as-needed`): varsayılan dil öneksiz (`''`), öteki `/<dil>`. */
export function localePrefix(locale: string): string {
  return locale === routing.defaultLocale ? '' : `/${locale}`;
}
