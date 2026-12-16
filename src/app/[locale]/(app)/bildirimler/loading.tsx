import { getTranslations } from 'next-intl/server';

import { SayfaYukleniyor } from '@/features/me/components/yukleniyor';

/** Bildirimler yükleniyor (koro-design B19 `durum=yukleniyor`): başlık + altı satır iskeleti. */
export default async function Loading() {
  const t = await getTranslations('notifications');
  return <SayfaYukleniyor title={t('title')} label={t('page.loading')} count={6} width="liste" />;
}
