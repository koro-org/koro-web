import { getTranslations } from 'next-intl/server';

import { ListeYukleniyor } from '@/features/public/components/liste-sayfasi';

/** Yükleniyor hâli (koro-design S1 `durum=yukleniyor`; WEB-112): başlık, süzgecin yeri, iskelet kartlar. */
export default async function Loading() {
  const t = await getTranslations('universities');
  return <ListeYukleniyor title={t('listTitle')} label={t('loading')} liste="universite" />;
}
