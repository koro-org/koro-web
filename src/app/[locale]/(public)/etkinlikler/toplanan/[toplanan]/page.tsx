import type { Metadata } from 'next';
import { getFormatter, getTranslations } from 'next-intl/server';
import { notFound } from 'next/navigation';

import { HataSayfasi } from '@/components/koro/hata-sayfasi';
import { ImportedEventDetail } from '@/features/events/components/imported-event-detail';
import { RemovalRequest } from '@/features/imported-events/components/removal-request';
import { loadImportedEvent } from '@/features/imported-events/data';
import { toImportedEventDetailView } from '@/features/imported-events/detail';
import { importedEventDescription, importedEventJsonLd } from '@/features/imported-events/seo';
import { formatImportedTime } from '@/features/imported-events/time';
import { importedEventPath } from '@/features/imported-events/view';
import { JsonLd } from '@/features/public/components/json-ld';
import { clubPath } from '@/features/public/paths';
import { absoluteUrl, publicPageMetadata, siteUrl } from '@/features/public/seo';
import { initLocale } from '@/i18n/server';
import { isUuid } from '@/lib/ids';

type Props = { params: Promise<{ locale: string; toplanan: string }> };

/**
 * Otomatik toplanan etkinliğin ayrıntısı (WEB-092 `getImportedEvent`; görünüm WEB-099 D şablonu, toplanan varyantı).
 * Biçim dışı kimlik API'ye gitmeden 404; gizli, kaldırılmış ya da silinmiş kayıt Go'da 404. Sayfa Koro etkinliği gibi
 * dizine açıktır (Q-88, WEB-131): kanonik, dil alternatifleri, OG, site haritası ve JSON-LD (düzenleyen kulüp, kaynak
 * sayfası). Biten etkinlik (`ended`) noindex: kayıt birkaç gün sonra silinir, arama sonucu 404'e düşmesin.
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
  if (event === 'cancelled') {
    return { title: t('errors.ingest.source_cancelled'), robots: { index: false, follow: true } };
  }
  const format = await getFormatter({ locale });
  return publicPageMetadata({
    path: importedEventPath(event.id),
    locale,
    title: event.title,
    description: importedEventDescription(event, {
      when: formatImportedTime(format, event),
      sourceLabel: t('koro.source.label'),
    }),
    siteName: t('common.appName'),
    ...(event.imageUrl ? { image: { url: event.imageUrl, kind: 'cover' as const } } : {}),
    indexable: !event.ended,
  });
}

export default async function Page({ params }: Props) {
  const { locale, event } = await resolveImportedEvent(params);
  if (event === 'cancelled') {
    const t = await getTranslations({ locale });
    return (
      <main id="main">
        <HataSayfasi kind="hata" title={t('errors.ingest.source_cancelled')} />
      </main>
    );
  }
  const base = siteUrl();
  return (
    <ImportedEventDetail
      event={toImportedEventDetailView(event)}
      head={
        <JsonLd
          data={importedEventJsonLd(
            event,
            absoluteUrl(importedEventPath(event.id), locale, base),
            event.club ? absoluteUrl(clubPath(event.club.slug), locale, base) : undefined,
          )}
        />
      }
      report={<RemovalRequest importedEventId={event.id} />}
    />
  );
}
