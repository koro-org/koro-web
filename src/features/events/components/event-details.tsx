import { CalendarIcon, MapPinIcon, UsersIcon, VideoIcon } from 'lucide-react';
import { useFormatter, useTranslations } from 'next-intl';
import type { ReactNode } from 'react';

import { ExternalLink } from '@/features/public/components/external-link';
import { JsonLd } from '@/features/public/components/json-ld';
import { orgPath } from '@/features/public/paths';
import { safeExternalUrl } from '@/features/public/text';
import { Link } from '@/i18n/navigation';

import {
  eventIcs,
  formatEventStart,
  formatEventWhen,
  icsHref,
  mapSearchUrl,
  registrationCta,
} from '../detail';
import { eventJsonLd } from '../seo';
import type { EventView } from '../view';
import { EventDetailLayout } from './event-detail-layout';
import { CalendarLink, CtaNoteText, EventMedia, Fact, FactList } from './event-detail-parts';
import { ReadMore } from './read-more';
import { RichText } from './rich-text';
import { ShareButton } from './share-button';

/**
 * Kayıt eyleminin yuvası. Kart ve mobil çubuk için iki kez çağrılır (her genişlikte biri görünür). `waitlist`:
 * kontenjan dolu, bekleme listesi açık ("Bekleme listesine gir"); `note`: kartın altındaki tek satır (okurun kaydı
 * varsa eylem onun yerine kendi durumunu yazar).
 */
export type RegistrationSlot = (cta: { waitlist: boolean; note?: ReactNode }) => ReactNode;

/**
 * Koro etkinliğinin detayı (07 §4.2 D şablonu, WEB-099). Public sayfada (`url` verilir) schema.org `Event`
 * JSON-LD ve paylaş simgesi; oturumlu görünümde (`(app)/etkinliklerim/etkinlik`, `university`/`members`) ikisi de
 * yok, aynı bileşen. Birincil eylem duruma göre tek (`registrationCta`): Kayıt ol / Bekleme listesine gir / Takvime
 * ekle / yok. `onlineUrl` yalnız Go onu oturumlu katılımcıya verdiyse.
 */
export function EventDetails({
  event,
  url,
  organizerUrl,
  action,
  onlineUrl,
}: {
  event: EventView;
  url?: string;
  organizerUrl?: string;
  action?: RegistrationSlot;
  onlineUrl?: string;
}) {
  const t = useTranslations('events.detail');
  const format = useFormatter();
  const cta = registrationCta(event);
  const timing = { startsAt: event.startsAt, endsAt: event.endsAt, timeZone: event.timeZone };
  const organizerPath = orgPath(event.organizer.kind, event.organizer.slug);
  const inPerson = event.format !== 'online';
  const place = [event.locationName, event.address, event.city].filter(Boolean).join(', ');
  const placeShort = [event.locationName, event.city].filter(Boolean).join(' · ') || place;
  const online = event.format !== 'in_person' ? safeExternalUrl(onlineUrl) : undefined;
  const calendar =
    event.status === 'published'
      ? icsHref(
          eventIcs({
            uid: event.eventId,
            title: event.title,
            startsAt: event.startsAt,
            endsAt: event.endsAt,
            ...(url ? { url } : {}),
            ...(inPerson && place ? { location: place } : {}),
          }),
        )
      : undefined;
  const calendarFile = `${event.slug || 'etkinlik'}.ics`;

  const note = cta.note ? <CtaNoteText note={cta.note} /> : undefined;
  const primary = (): ReactNode => {
    if (cta.kind === 'register') return action?.({ waitlist: cta.waitlist, note }) ?? note;
    if (cta.kind === 'calendar' && calendar) {
      return (
        <>
          <CalendarLink
            href={calendar}
            fileName={calendarFile}
            label={t('addToCalendar')}
            primary
          />
          {note}
        </>
      );
    }
    return note;
  };
  // Mobil çubukta not gizlenir (`cta-note`); düğme yoksa durum satırı çubukta görünür kalmalı.
  const barAction =
    cta.kind === 'none' || (cta.kind === 'calendar' && !calendar) ? (
      <CtaNoteText note={cta.note} bare />
    ) : (
      primary()
    );

  return (
    <EventDetailLayout
      head={url ? <JsonLd data={eventJsonLd(event, url, organizerUrl)} /> : null}
      title={event.title}
      facts={
        <FactList>
          <Fact icon={UsersIcon} label={t('organizer')}>
            {organizerPath ? (
              <Link href={organizerPath}>{event.organizer.name}</Link>
            ) : (
              event.organizer.name
            )}
          </Fact>
          <Fact icon={CalendarIcon} label={t('when')}>
            <time dateTime={event.startsAt} className="tabular-nums">
              {formatEventWhen(format, timing)}
            </time>
          </Fact>
          {inPerson && placeShort ? (
            <Fact icon={MapPinIcon} label={t('where')}>
              {placeShort}
            </Fact>
          ) : null}
          {event.format !== 'in_person' ? (
            <Fact icon={VideoIcon} label={t('online')}>
              {online ? (
                <ExternalLink href={online}>{t('onlineJoin')}</ExternalLink>
              ) : (
                t('onlineAfterRegistration')
              )}
            </Fact>
          ) : null}
        </FactList>
      }
      media={
        <EventMedia
          src={event.coverUrl}
          alt={t('coverAlt', { title: event.title })}
          seed={event.organizer.slug || event.organizer.name}
          label={event.organizer.name}
        />
      }
      cardLabel={t('participation')}
      card={primary()}
      bar={{ when: formatEventStart(format, event), action: barAction }}
      secondary={
        url || (calendar && cta.kind !== 'calendar') ? (
          <>
            {url ? (
              <ShareButton
                url={url}
                title={event.title}
                label={t('share')}
                copied={t('linkCopied')}
              />
            ) : null}
            {calendar && cta.kind !== 'calendar' ? (
              <CalendarLink href={calendar} fileName={calendarFile} label={t('addToCalendar')} />
            ) : null}
          </>
        ) : undefined
      }
    >
      {event.description.length > 0 || event.summary ? (
        <section aria-labelledby="event-about">
          <h2 id="event-about" className="mt-0">
            {t('about')}
          </h2>
          <ReadMore label={t('readMore')}>
            {event.description.length > 0 ? (
              <RichText blocks={event.description} />
            ) : (
              <p>{event.summary}</p>
            )}
          </ReadMore>
        </section>
      ) : null}
      {inPerson && place ? (
        <section aria-labelledby="event-location">
          <h2 id="event-location" className="mt-0">
            {t('location')}
          </h2>
          <address className="not-italic">{place}</address>
          <p className="mt-2 mb-0">
            <a
              href={mapSearchUrl(place)}
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold text-primary underline underline-offset-2"
            >
              {t('openMap')} ↗<span className="sr-only"> {t('newTab')}</span>
            </a>
          </p>
        </section>
      ) : null}
    </EventDetailLayout>
  );
}
