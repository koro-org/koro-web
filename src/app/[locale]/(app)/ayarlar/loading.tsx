import { getTranslations } from 'next-intl/server';

import { SayfaYukleniyor } from '@/features/me/components/yukleniyor';

/** Ayarlar yükleniyor (koro-design B23–B27 `durum=yukleniyor`): görünmez başlık + tek canlı kart. */
export default async function Loading() {
  const t = await getTranslations('settings');
  return (
    <SayfaYukleniyor title={t('title')} label={t('page.loading')} count={1} visibleTitle={false} />
  );
}
