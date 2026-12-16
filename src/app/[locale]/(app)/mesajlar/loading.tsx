import { getTranslations } from 'next-intl/server';

import { IskeletKart } from '@/components/koro/iskelet';

/** Konuşma yükleniyor (koro-design B20 `durum=yukleniyor`): tek canlı iskelet kart. */
export default async function Loading() {
  const t = await getTranslations('messages');
  return <IskeletKart live liveLabel={t('detail.loading')} label={`${t('detail.loading')}…`} />;
}
