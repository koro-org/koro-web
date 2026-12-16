import { getTranslations } from 'next-intl/server';

import { IskeletListesi } from '@/components/koro/iskelet';

/** Kulüplerin yükleniyor (koro-design B22 `durum=yukleniyor`): sekmenin yerinde dört satır iskeleti. */
export default async function Loading() {
  const t = await getTranslations('follows.myClubs');
  return <IskeletListesi count={4} liveLabel={t('loading')} label={`${t('loading')}…`} />;
}
