import { hasLocale } from 'next-intl';
import { setRequestLocale } from 'next-intl/server';
import { notFound } from 'next/navigation';

import { type Locale, routing } from './routing';

export type LocaleParams = { params: Promise<{ locale: string }> };

/** Layout/sayfa başında: dili doğrular (geçersizse 404) ve next-intl'e bildirir. */
export async function initLocale(params: LocaleParams['params']): Promise<Locale> {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);
  return locale;
}
