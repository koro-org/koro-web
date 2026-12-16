import { getTranslations } from 'next-intl/server';
import type { ReactNode } from 'react';

import { KuluplerimSekmeleri } from '@/features/follows/components/kuluplerim-sekmeleri';
import { SAYFA_GENISLIGI, SayfaBasligi } from '@/features/me/components/site-page';
import { Link } from '@/i18n/navigation';
import { initLocale, type LocaleParams } from '@/i18n/server';
import { FEED_PATH } from '@/lib/routes';

/**
 * Kulüplerim (koro-design B22, WEB-111): başlık, dört sekme (her biri kendi adresi), sekmenin listesi ve altta
 * "Takip ettiklerinin duyuruları ve fırsatlar" bağlantısı (Duyurular menüde yok, buradan açılır; NOTLAR §6.9).
 */
export default async function Layout({ children, params }: LocaleParams & { children: ReactNode }) {
  await initLocale(params);
  const t = await getTranslations('follows');
  return (
    <main id="main" className={SAYFA_GENISLIGI.form}>
      <SayfaBasligi>{t('myClubs.title')}</SayfaBasligi>
      <KuluplerimSekmeleri />
      <div className="pt-4">{children}</div>
      <p className="mt-8 mb-0">
        <Link href={FEED_PATH} className="font-semibold text-primary underline underline-offset-2">
          {t('myClubs.feedLink')}
        </Link>
      </p>
    </main>
  );
}
