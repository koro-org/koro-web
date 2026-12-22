import { getTranslations } from 'next-intl/server';

import { IskeletListesi } from '@/components/koro/iskelet';

/** Biletler yükleniyor (B17 `durum=yukleniyor`): satır iskeleti, ilki canlı üç ses. */
export default async function Loading() {
  const t = await getTranslations('tickets');
  return (
    <main id="main" aria-busy="true">
      <h1 className="sr-only">{t('title')}</h1>
      <IskeletListesi
        count={4}
        liveLabel={t('loading')}
        label={t('loadingLabel')}
        className="pt-8"
      />
    </main>
  );
}
