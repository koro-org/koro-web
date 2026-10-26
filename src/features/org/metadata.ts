import 'server-only';

import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { initLocale, type LocaleParams } from '@/i18n/server';
import type messages from '@/messages/tr.json';

export type OrgTitleKey = keyof (typeof messages)['org']['titles'];

/** Org paneli sayfasının `<title>`'ı (robots noindex `(org)/layout.tsx`'te). Org adı başlığa girmez. */
export function orgTitle(key: OrgTitleKey) {
  return async ({ params }: LocaleParams): Promise<Metadata> => {
    const locale = await initLocale(params);
    const t = await getTranslations({ locale, namespace: 'org.titles' });
    return { title: t(key) };
  };
}
