import 'server-only';

import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { initLocale, type LocaleParams } from '@/i18n/server';
import type messages from '@/messages/tr.json';

export type AppTitleKey = keyof (typeof messages)['appShell']['titles'];

/** Öğrenci alanı sayfasının `<title>`'ı (robots noindex `(app)/layout.tsx`'te). */
export function appTitle(key: AppTitleKey) {
  return async ({ params }: LocaleParams): Promise<Metadata> => {
    const locale = await initLocale(params);
    const t = await getTranslations({ locale, namespace: 'appShell.titles' });
    return { title: t(key) };
  };
}
