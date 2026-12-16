import { getTranslations } from 'next-intl/server';

import { MetinYukleniyor } from '@/features/legal/components/metin-duzen';
import { ListeBasligi } from '@/features/public/components/liste-sayfasi';

/** Yükleniyor hâli (koro-design S1 B28 `durum=yukleniyor`; WEB-112). */
export default async function Loading() {
  const t = await getTranslations('sources');
  return (
    <main id="main" aria-busy="true" className="pb-14">
      <ListeBasligi>{t('title')}</ListeBasligi>
      <MetinYukleniyor label={t('loading')} />
    </main>
  );
}
