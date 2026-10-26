import 'server-only';

import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { initLocale, type LocaleParams } from '@/i18n/server';
import type messages from '@/messages/tr.json';

export type CompanyTitleKey = keyof (typeof messages)['company']['titles'];

/**
 * Şirket paneli sayfasının `<title>`'ı (robots noindex `(org)/layout.tsx`'te; `orgTitle` ile aynı kalıp, şirkete özgü
 * başlıklar kendi ad alanında). Org adı ve kişisel veri başlığa girmez.
 */
export function companyTitle(key: CompanyTitleKey) {
  return async ({ params }: LocaleParams): Promise<Metadata> => {
    const locale = await initLocale(params);
    const t = await getTranslations({ locale, namespace: 'company.titles' });
    return { title: t(key) };
  };
}
