import { getTranslations } from 'next-intl/server';

import { IskeletKart } from '@/components/koro/iskelet';

/** Bilet yükleniyor (B18 `durum=yukleniyor`): canlı iskelet kart. */
export default async function Loading() {
  const t = await getTranslations('tickets.detail');
  return (
    <main id="main" aria-busy="true">
      <h1 className="sr-only">{t('title')}</h1>
      <IskeletKart
        live
        label={t('loading')}
        liveLabel={t('loadingLive')}
        className="mt-4 max-w-110"
      />
    </main>
  );
}
