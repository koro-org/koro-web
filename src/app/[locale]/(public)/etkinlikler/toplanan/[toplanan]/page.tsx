import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { notFound } from 'next/navigation';

import { ImportedEventDetail } from '@/features/events/components/imported-event-detail';
import { IMPORTED_EVENT_ROBOTS } from '@/features/events/detail';
import { RemovalRequest } from '@/features/imported-events/components/removal-request';
import { loadImportedEvent } from '@/features/imported-events/data';
import { toImportedEventDetailView } from '@/features/imported-events/detail';
import { importedEventPath } from '@/features/imported-events/view';
import { publicPageMetadata } from '@/features/public/seo';
import { initLocale } from '@/i18n/server';
import { isUuid } from '@/lib/ids';

type Props = { params: Promise<{ locale: string; toplanan: string }> };

/**
 * Otomatik toplanan etkinliğin ayrıntısı (WEB-092 `getImportedEvent`; görünüm WEB-099 D şablonu, toplanan varyantı).
 * Biçim dışı kimlik API'ye gitmeden 404; gizli, bitmiş ya da silinmiş kayıt Go'da 404. Sayfa **dizine girmez**
 * (`IMPORTED_EVENT_ROBOTS`), JSON-LD yok ve site haritasında yoktur: içerik başka sitenin duyurusudur.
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
  return {
    ...publicPageMetadata({
      path: importedEventPath(event.id),
      locale,
      title: event.title,
      // Herkese açık yüzde "otomatik toplandı" yazılmaz (07 Ç-4): açıklama kaynak satırıyla aynı.
      description: `${t('koro.source.label')}: ${event.sourceHost}`,
      siteName: t('common.appName'),
      indexable: false,
    }),
    robots: IMPORTED_EVENT_ROBOTS,
  };
}

export default async function Page({ params }: Props) {
  const { event } = await resolveImportedEvent(params);
  return (
    <ImportedEventDetail
      event={toImportedEventDetailView(event)}
      report={<RemovalRequest importedEventId={event.id} />}
    />
  );
}
