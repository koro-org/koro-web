import { getTranslations } from 'next-intl/server';

import type messages from '@/messages/tr.json';

export type PageKey = keyof (typeof messages)['pages'];

/** Tasarım gelene kadar her rotanın yer tutucusu (UI yok). */
export async function Placeholder({ page, detail }: { page: PageKey; detail?: string }) {
  const t = await getTranslations();
  return (
    <main id="main">
      <h1>
        {t(`pages.${page}`)}
        {detail ? `: ${detail}` : null}
      </h1>
      <p>{t('common.comingSoon')}</p>
    </main>
  );
}
