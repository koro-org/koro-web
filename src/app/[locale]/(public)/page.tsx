import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { connection } from 'next/server';

import { requestNow } from '@/features/events/agenda-data';
import { HomePage } from '@/features/home/components/home-page';
import { HOME_PATH, homeJsonLd } from '@/features/home/seo';
import { absoluteUrl, publicPageMetadata, siteUrl } from '@/features/public/seo';
import { initLocale, type LocaleParams } from '@/i18n/server';

export async function generateMetadata({ params }: LocaleParams): Promise<Metadata> {
  const locale = await initLocale(params);
  await connection(); // env (site adresi) istek anında; build'de çalışma zamanı env'i yok (WEB-045)
  const t = await getTranslations({ locale });
  return publicPageMetadata({
    path: HOME_PATH,
    locale,
    title: t('home.metaTitle'),
    description: t('home.metaDescription'),
    siteName: t('common.appName'),
  });
}

/**
 * Ana sayfa (WEB-050 → WEB-098 keşif sayfası). Oturumlu okur da burada kalır (yönlendirme yok). Site adresi env'den ve
 * "bu hafta" istek anından: ikisi de `connection()` ile istek anında okunur.
 */
export default async function Page({ params }: LocaleParams) {
  const locale = await initLocale(params);
  const now = await requestNow();
  const t = await getTranslations({ locale });
  const site = siteUrl();
  return (
    <HomePage
      locale={locale}
      now={now}
      jsonLd={homeJsonLd({
        siteUrl: site,
        pageUrl: absoluteUrl(HOME_PATH, locale, site),
        name: t('common.appName'),
        description: t('home.metaDescription'),
        locale,
      })}
    />
  );
}
