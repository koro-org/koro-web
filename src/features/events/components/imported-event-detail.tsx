import { CalendarIcon, MapPinIcon, UsersIcon } from 'lucide-react';
import { useFormatter, useTranslations } from 'next-intl';
import type { ReactNode } from 'react';

import { type EtkinlikKaynagi, KaynakSatiri, safeHttpUrl } from '@/components/koro/kaynak';
import { Link } from '@/i18n/navigation';

import { formatEventStart, formatEventWhen } from '../detail';
import { EventDetailLayout } from './event-detail-layout';
import { ExternalAction, EventMedia, Fact, FactList } from './event-detail-parts';

/**
 * Toplanan etkinliğin detay verisi (WEB-092 `ImportedEventView`'dan `toImportedEventDetailView` ile eşlenir; sayfa
 * `/etkinlikler/toplanan/[toplanan]`). Kayıt, katılım, sayı yok: Koro etkinliği değildir.
 */
export type ImportedEventDetailView = {
  title: string;
  startsAt: string;
  endsAt?: string;
  allDay: boolean;
  timeZone: string;
  locationText?: string;
  /** Kopyalanmış küçük afiş (Q-84; public medya adresi, `publicMediaUrl` süzgecinden geçmiş). Yoksa yedek kapak. */
  posterUrl?: string;
  /** Dış kayıt/başvuru formu (yalnız http(s)). */
  formUrl?: string;
  source: EtkinlikKaynagi;
  /** Eşleşmiş kulüp (public sayfa yolu). */
  club?: { name: string; href: string };
};

/**
 * Toplanan etkinliğin detayı (07 §4.2, §6.2; WEB-099 ek kabulü): aynı D şablonu, farkı yalnız yuvalarda.
 * - Görsel: afiş kırpılmadan (4:5 çerçeve, `object-contain`), yoksa yedek kapak.
 * - Birincil düğme: dış form varsa **"Başvuru formunu aç ↗"**, yoksa Instagram kaynağında **"Instagram'da gör ↗"**,
 *   web kaynağında **"Paylaşımı gör ↗"**; adres yoksa düğme yok. **"Kayıt ol" hiçbir yerde yazılmaz.**
 * - Kaynak satırı kartın altında ("Kaynak: @kulup · Instagram · 28 Kas"); birincil düğme zaten gönderiye gidiyorsa
 *   satırdaki bağlantı çizilmez (aynı eylem için iki bağlantı yok).
 * - Gömme (embed), Instagram simgesi, JSON-LD yok; sayfa `noindex` (`IMPORTED_EVENT_ROBOTS`, sayfa metadata'sı).
 * - Sayfa sonunda "Bilgi hatalı mı?" ve `report` (WEB-092 `RemovalRequest` diyaloğu, "Bildir").
 */
export function ImportedEventDetail({
  event,
  report,
}: {
  event: ImportedEventDetailView;
  report?: ReactNode;
}) {
  const t = useTranslations('events.detail');
  const tSource = useTranslations('koro.source');
  const format = useFormatter();
  const formUrl = safeHttpUrl(event.formUrl);
  const sourceUrl = event.source.url;
  let primary: ReactNode = null;
  if (formUrl) {
    primary = (
      <ExternalAction href={formUrl} newTab={t('newTab')}>
        {t('openForm')}
      </ExternalAction>
    );
  } else if (sourceUrl) {
    primary = (
      <ExternalAction href={sourceUrl} newTab={t('newTab')}>
        {event.source.kind === 'instagram' ? tSource('viewOnInstagram') : t('viewPost')}
      </ExternalAction>
    );
  }
  const source = (
    <KaynakSatiri source={event.source} timeZone={event.timeZone} link={!!formUrl || !sourceUrl} />
  );
  const timing = {
    startsAt: event.startsAt,
    ...(event.endsAt ? { endsAt: event.endsAt } : {}),
    timeZone: event.timeZone,
    allDay: event.allDay,
  };

  return (
    <EventDetailLayout
      title={event.title}
      facts={
        <FactList>
          {event.club ? (
            <Fact icon={UsersIcon} label={t('organizer')}>
              <Link href={event.club.href}>{event.club.name}</Link>
            </Fact>
          ) : null}
          <Fact icon={CalendarIcon} label={t('when')}>
            <time dateTime={event.startsAt} className="tabular-nums">
              {formatEventWhen(format, timing)}
            </time>
          </Fact>
          {event.locationText ? (
            <Fact icon={MapPinIcon} label={t('where')}>
              {event.locationText}
            </Fact>
          ) : null}
        </FactList>
      }
      media={
        <EventMedia
          src={event.posterUrl}
          alt={t('posterAlt', { title: event.title })}
          seed={event.club?.name ?? (event.source.kind === 'web' ? event.source.host : event.title)}
          {...(event.club ? { label: event.club.name } : {})}
        />
      }
      cardLabel={t('participation')}
      card={primary ?? source}
      bar={{ when: formatEventStart(format, timing), action: primary ?? source }}
      secondary={primary ? source : undefined}
      footer={
        report ? (
          <p className="m-0 flex flex-wrap items-baseline gap-x-2">
            {t('reportPrompt')} {report}
          </p>
        ) : undefined
      }
    />
  );
}
