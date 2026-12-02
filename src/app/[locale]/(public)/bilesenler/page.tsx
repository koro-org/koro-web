import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { connection } from 'next/server';

import { ComponentPreview } from '@/features/component-preview/component-preview';
import { previewStatus } from '@/features/component-preview/status';
import { initLocale, type LocaleParams } from '@/i18n/server';
import { serverEnv } from '@/lib/env';

export async function generateMetadata({ params }: LocaleParams): Promise<Metadata> {
  const locale = await initLocale(params);
  const t = await getTranslations({ locale, namespace: 'componentPreview' });
  return { title: t('title'), robots: { index: false, follow: false } };
}

/**
 * Bileşen önizlemesi (WEB-093): geliştiriciler ve görsel denetim için. `KORO_COMPONENT_PREVIEW` kapalıysa (üretim
 * varsayılanı) 404; site haritasında yok, noindex. Env istek anında okunur (`connection()`).
 */
export default async function Page({
  params,
  searchParams,
}: LocaleParams & { searchParams: Promise<{ durum?: string | string[] }> }) {
  await initLocale(params);
  await connection();
  if (!serverEnv().KORO_COMPONENT_PREVIEW) notFound();
  const { durum } = await searchParams;
  return (
    <main id="main">
      <ComponentPreview status={previewStatus(durum)} />
    </main>
  );
}
