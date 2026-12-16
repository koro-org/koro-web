import { getTranslations } from 'next-intl/server';
import type { ReactNode } from 'react';

import { FeedNav } from '@/features/feed/components/feed-nav';
import { SAYFA_GENISLIGI, SayfaBasligi } from '@/features/me/components/site-page';
import { initLocale, type LocaleParams } from '@/i18n/server';

/**
 * Duyurular (koro-design B10, WEB-111): başlık + bölümler (Akış · Kaydedilenler · Gizlenenler). Menüde yok;
 * Kulüplerim'den ve ana sayfanın "Senin için"inden açılır (NOTLAR §6.9).
 */
export default async function Layout({ children, params }: LocaleParams & { children: ReactNode }) {
  await initLocale(params);
  const t = await getTranslations('feed');
  return (
    <main id="main" className={SAYFA_GENISLIGI.liste}>
      <SayfaBasligi>{t('title')}</SayfaBasligi>
      <FeedNav />
      {children}
    </main>
  );
}
