import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { initLocale, type LocaleParams } from './server';

/**
 * Yalnız başlık taşıyan sayfaların `generateMetadata`'sı: `export const generateMetadata = titleMetadata('…')`.
 * Anahtar `messages/tr.json`'daki bir metin olmalı (anahtar eşliği testi en.json'ı da denetler).
 */
export function titleMetadata(key: string) {
  return async function generateMetadata({ params }: LocaleParams): Promise<Metadata> {
    const locale = await initLocale(params);
    const t = await getTranslations({ locale });
    return { title: t(key as never) };
  };
}
