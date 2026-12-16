import { getTranslations } from 'next-intl/server';

import { IskeletListesi } from '@/components/koro/iskelet';

/** Gönderiler yükleniyor (koro-design B10 `durum=yukleniyor`): üç kart iskeleti. */
export default async function Loading() {
  const t = await getTranslations('feed');
  return <IskeletListesi count={3} liveLabel={t('loading')} label={`${t('loading')}…`} />;
}
