import { getTranslations } from 'next-intl/server';

import { SayfaYukleniyor } from '@/features/me/components/yukleniyor';

/** Profil yükleniyor (koro-design B21 `durum=yukleniyor`): görünmez başlık + tek canlı kart. */
export default async function Loading() {
  const t = await getTranslations('profile');
  return (
    <SayfaYukleniyor
      title={t('title')}
      label={t('page.loading')}
      count={1}
      width="form"
      visibleTitle={false}
    />
  );
}
