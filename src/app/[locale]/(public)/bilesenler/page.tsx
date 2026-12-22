import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { NextIntlClientProvider } from 'next-intl';
import { getTranslations } from 'next-intl/server';
import { connection } from 'next/server';

import { ComponentPreview } from '@/features/component-preview/component-preview';
import { GrafikPreview } from '@/features/component-preview/grafik-preview';
import { KoroPreview, type KoroPreviewSearch } from '@/features/component-preview/koro-preview';
import { previewStatus } from '@/features/component-preview/status';
import { initLocale, type LocaleParams } from '@/i18n/server';
import { serverEnv } from '@/lib/env';

export async function generateMetadata({ params }: LocaleParams): Promise<Metadata> {
  const locale = await initLocale(params);
  const t = await getTranslations({ locale, namespace: 'componentPreview' });
  return { title: t('title'), robots: { index: false, follow: false } };
}

/**
 * Bileşen önizlemesi (WEB-093; keşif bileşenleri WEB-097, panel grafikleri WEB-108): geliştiriciler ve görsel denetim için. `KORO_COMPONENT_PREVIEW` kapalıysa (üretim
 * varsayılanı) 404; site haritasında yok, noindex. Env istek anında okunur (`connection()`).
 */
export default async function Page({
  params,
  searchParams,
}: LocaleParams & { searchParams: Promise<KoroPreviewSearch> }) {
  await initLocale(params);
  await connection();
  if (!serverEnv().KORO_COMPONENT_PREVIEW) notFound();
  const search = await searchParams;
  return (
    <main id="main">
      <NextIntlClientProvider>
        <ComponentPreview status={previewStatus(search.durum)} />
        <KoroPreview search={search} />
        <GrafikPreview />
      </NextIntlClientProvider>
    </main>
  );
}
