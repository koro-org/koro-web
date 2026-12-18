import { getTranslations } from 'next-intl/server';

import { ListeYukleniyor } from '@/features/public/components/liste-sayfasi';

/** Yükleniyor hâli (koro-design S1 `durum=yukleniyor`; WEB-112): başlık + iskelet kartlar. */
export default async function Loading() {
  const t = await getTranslations('companies');
  return <ListeYukleniyor title={t('listTitle')} label={t('loading')} columns={3} sik />;
}
