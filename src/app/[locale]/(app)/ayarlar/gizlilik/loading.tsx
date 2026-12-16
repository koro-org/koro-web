import { getTranslations } from 'next-intl/server';

import { SayfaYukleniyor } from '@/features/me/components/yukleniyor';

/** Gizlilik ayarların yükleniyor (koro-design B26 `durum=yukleniyor`). */
export default async function Loading() {
  const t = await getTranslations('privacy');
  return (
    <SayfaYukleniyor
      title={t('settings.title')}
      label={t('page.loading')}
      count={1}
      visibleTitle={false}
    />
  );
}
