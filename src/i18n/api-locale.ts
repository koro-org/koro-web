import type { Locale } from './routing';

/** Uygulama dili → Go sözleşmesindeki dil (`RegisterInputBody.locale`, `MeDTO.locale`). */
const API_LOCALES = { tr: 'tr-TR', en: 'en-US' } as const satisfies Record<Locale, string>;

export type ApiLocale = (typeof API_LOCALES)[Locale];

export function apiLocale(locale: Locale): ApiLocale {
  return API_LOCALES[locale];
}
