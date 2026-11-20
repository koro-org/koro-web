import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { notFound } from 'next/navigation';

import { ImportedEventDetails } from '@/features/imported-events/components/imported-event-details';
import { loadImportedEvent } from '@/features/imported-events/data';
import { importedEventPath } from '@/features/imported-events/view';
import { publicPageMetadata } from '@/features/public/seo';
import { initLocale } from '@/i18n/server';
import { isUuid } from '@/lib/ids';

type Props = { params: Promise<{ locale: string; toplanan: string }> };

/**
 * Otomatik toplanan etkinliğin ayrıntısı (WEB-092; `getImportedEvent`). Biçim dışı kimlik API'ye gitmeden 404; gizli,
 * bitmiş ya da silinmiş kayıt Go'da 404. Sayfa **dizine girmez** ve site haritasında yoktur: içerik başka sitenin
 * duyurusudur, asıl kaynak "Kaynağa git"tir (WEB-092 kararı).
 */
async function resolveImportedEvent(params: Props['params']) {
  const locale = await initLocale(params);
  const { toplanan } = await params;
  if (!isUuid(toplanan)) notFound();
  const event = await loadImportedEvent(toplanan);
  if (!event) notFound();
  return { locale, event };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, event } = await resolveImportedEvent(params);
  const t = await getTranslations({ locale });
  return publicPageMetadata({
    path: importedEventPath(event.id),
    locale,
    title: event.title,
    description: t('importedEvents.label', { host: event.sourceHost }),
    siteName: t('common.appName'),
    indexable: false,
  });
}

export default async function Page({ params }: Props) {
  const { event } = await resolveImportedEvent(params);
  return <ImportedEventDetails event={event} />;
}
