import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { connection } from 'next/server';

import { wholePage } from '@/components/shell/whole-page';
import { DisclosurePage } from '@/features/disclosure/components/disclosure-page';
import { DISCLOSURE_PATH, disclosureView } from '@/features/disclosure/view';
import { publicPageMetadata } from '@/features/public/seo';
import { initLocale, type LocaleParams } from '@/i18n/server';
import { serverEnv } from '@/lib/env';

/** İletişim adresi ayarlanmamışken sayfa dizine girmez ("adres yok" arama sonucu olmasın). */
export async function generateMetadata({ params }: LocaleParams): Promise<Metadata> {
  const locale = await initLocale(params);
  await connection(); // env istek anında; build'de çalışma zamanı env'i yok
  const t = await getTranslations({ locale });
  return publicPageMetadata({
    path: DISCLOSURE_PATH,
    locale,
    title: t('disclosure.title'),
    description: t('disclosure.description'),
    siteName: t('common.appName'),
    indexable: disclosureView(serverEnv()).contact !== undefined,
  });
}

/**
 * Sorumlu ifşa (WEB-079). İletişim adresi security.txt ile aynı ayardan (`KORO_SECURITY_CONTACT`), istek anında
 * okunur (tek imaj, çok ortam).
 */
async function Page({ params }: LocaleParams) {
  await initLocale(params);
  await connection();
  return <DisclosurePage view={disclosureView(serverEnv())} />;
}

export default wholePage(Page);
