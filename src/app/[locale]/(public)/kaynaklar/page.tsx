import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { connection } from 'next/server';

import { publicPageMetadata } from '@/features/public/seo';
import { SourcesPage } from '@/features/sources/components/sources-page';
import { botView, SOURCES_PATH } from '@/features/sources/view';
import { initLocale, type LocaleParams } from '@/i18n/server';
import { serverEnv } from '@/lib/env';

export async function generateMetadata({ params }: LocaleParams): Promise<Metadata> {
  const locale = await initLocale(params);
  await connection(); // env (site adresi) istek anında; build'de çalışma zamanı env'i yok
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
 * Kaynaklar (07 Ç-15; WEB-094, içerik WEB-092). `/bot` buraya (`#korobot`) 308 ile yönlenir (`next.config.ts`). Alan
 * adı ve iletişim adresi istek anında ayardan (tek imaj, çok ortam; `/guvenlik` kalıbı, WEB-079).
 */
export default async function Page({ params }: LocaleParams) {
  await initLocale(params);
  await connection();
  return <SourcesPage view={botView(serverEnv())} />;
}
