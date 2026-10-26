import 'server-only';

import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { initLocale, type LocaleParams } from '@/i18n/server';
import type messages from '@/messages/tr.json';

export type AdminTitleKey = keyof (typeof messages)['admin']['titles'];

/** Yönetim sayfasının `<title>`'ı (robots noindex `(admin)/layout.tsx`'te). Kişi ya da org adı başlığa girmez. */
export function adminTitle(key: AdminTitleKey) {
  return async ({ params }: LocaleParams): Promise<Metadata> => {
    const locale = await initLocale(params);
    const t = await getTranslations({ locale, namespace: 'admin.titles' });
    return { title: t(key) };
  };
}
