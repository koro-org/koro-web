import { getTranslations } from 'next-intl/server';

import { HukukiBasi, MetinYukleniyor } from '@/features/legal/components/metin-duzen';

/** Yükleniyor hâli (koro-design S1 B29 `durum=yukleniyor`; WEB-112): başlık + menü + iskelet. */
export default async function Loading() {
  const t = await getTranslations('legal');
  return (
    <main id="main" aria-busy="true" className="pb-14">
      <HukukiBasi current="privacy_notice" />
      <MetinYukleniyor label={t('loading')} />
    </main>
  );
}
