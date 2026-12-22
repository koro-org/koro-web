import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { connection } from 'next/server';

import { wholePage } from '@/components/shell/whole-page';
import { publicPageMetadata } from '@/features/public/seo';
import { SourcesPage } from '@/features/sources/components/sources-page';
import { SOURCES_PATH } from '@/features/sources/view';
import { initLocale, type LocaleParams } from '@/i18n/server';

export async function generateMetadata({ params }: LocaleParams): Promise<Metadata> {
  const locale = await initLocale(params);
  await connection(); // site adresi (kanonik) istek anında; build'de çalışma zamanı env'i yok
  const t = await getTranslations({ locale });
  return publicPageMetadata({
    path: SOURCES_PATH,
    locale,
    title: t('sources.title'),
    description: t('sources.description'),
    siteName: t('common.appName'),
  });
}

/**
 * Kaynaklar (07 Ç-15; WEB-094; metin koro-design S1 B28 taslağı, WEB-112). `/bot` buraya (`#korobot`) 308 ile
 * yönlenir (`next.config.ts`). Metin taslaktır; ayardan yalnız iletişim adresi okunur
 * (`KORO_BOT_CONTACT`, WEB-153).
 */
async function Page({ params }: LocaleParams) {
  await initLocale(params);
  return <SourcesPage />;
}

export default wholePage(Page);
