import {
  BadgeCheckIcon,
  CalendarIcon,
  CalendarPlusIcon,
  ExternalLinkIcon,
  MapPinIcon,
  VideoIcon,
} from 'lucide-react';
import { useFormatter, useTranslations } from 'next-intl';
import type { ReactNode } from 'react';

import { Amblem } from '@/components/koro/kulup-karti';
import { buttonVariants } from '@/components/ui/button';
import type { ClubView } from '@/features/clubs/view';
import { JsonLd } from '@/features/public/components/json-ld';
import { labelOr } from '@/features/public/labels';
import { EVENTS_PATH, orgPath } from '@/features/public/paths';
import type { RegistrationSlotProps } from '@/features/registration/components/registration-action';
import type {
  RegistrationCalendar,
  RegistrationSummary,
} from '@/features/registration/components/registration-parts';
import { Link } from '@/i18n/navigation';

import {
  eventIcs,
  formatEventStart,
  formatEventWhen,
  icsHref,
  mapSearchUrl,
  type RegistrationTiming,
  registrationCta,
} from '../detail';
import { eventJsonLd } from '../seo';
import type { EventView } from '../view';
import { DetailSection, EventDetailLayout } from './event-detail-layout';
import { CtaStatus, EventMedia, Fact, FactList, Organizer } from './event-detail-parts';
import { ReadMore } from './read-more';
import { RichText } from './rich-text';
import { ShareButton } from './share-button';

/**
 * Kayıt eyleminin yuvası (`RegistrationSlotProps`). Kart ve eylem çubuğu için iki kez çağrılır (her genişlikte biri
 * görünür). `waitlist`: kontenjan dolu, bekleme listesi açık ("Bekleme listesine gir"); `approval`: kulüp onayıyla
 * kesinleşir; `full`: kontenjan dolu; `closed`: yeni kayıt alınmıyor ama okurun kendi kaydı gösterilir (K02); `note`:
 * kartın altındaki tek satır; `timing`: kayıt penceresi (istek anında karar, K03); `summary` ve `calendar` kayıt
 * penceresinin özeti ve sonucun "Takvimine ekle"si.
 */
export type RegistrationSlot = (cta: RegistrationSlotProps) => ReactNode;

/**
 * Koro etkinliğinin detayı (koro-design S1 `etkinlik`; 07 §4.2 D şablonu, WEB-099 → WEB-109). Public sayfada (`url`
 * verilir) schema.org `Event` JSON-LD ve "Paylaş"; oturumlu görünümde (`(app)/etkinliklerim/etkinlik`) ikisi de yok,
 * aynı bileşen. Birincil eylem duruma göre tek (`registrationCta`): Etkinliğe kaydol / Bekleme listesine gir / Takvime ekle /
 * yok (rozet + satır: "Dolu", "İptal edildi", "Sona erdi"). Düzenleyen kulübün kartı (`club`) varsa başlıkta amblem,
 * tik ve üniversite, gövdede "Düzenleyen" bölümü ve takip düğmesi (`follow`). Çevrim içi satırı `online` yuvasıdır
 * (oturuma göre "Çevrim içi katıl"; K01), verilmezse "bağlantı kayıttan sonra".
 */
export function EventDetails({
  event,
  url,
  organizerUrl,
  club,
  follow,
  action,
  online,
}: {
  event: EventView;
  url?: string;
  organizerUrl?: string;
  /** Düzenleyen kulüp (önbellekli okuma; yoksa yalnız ad). */
  club?: ClubView;
  /** "Düzenleyen" bölümündeki takip düğmesi (oturuma göre; önbellek dışı delik). */
  follow?: ReactNode;
  action?: RegistrationSlot;
  /** "Çevrim içi" satırının içeriği (okura göre; önbellek dışı). */
  online?: ReactNode;
}) {
  const t = useTranslations('events');
  const tDetail = useTranslations('events.detail');
  const tClubs = useTranslations('clubs.categories');
  const tCategories = useTranslations('events.categories');
  const tKoro = useTranslations('koro.club');
  const format = useFormatter();
  const cta = registrationCta(event);
  const ended = cta.kind === 'none' && cta.note.key === 'ended';
  const timing = { startsAt: event.startsAt, endsAt: event.endsAt, timeZone: event.timeZone };
  const organizerPath = orgPath(event.organizer.kind, event.organizer.slug);
  const inPerson = event.format !== 'online';
  const place = [event.locationName, event.address, event.city].filter(Boolean).join(', ');
  const placeShort =
    [[event.locationName, club?.university.shortName].filter(Boolean).join(', '), event.city]
      .filter(Boolean)
      .join(' · ') || place;
  const calendar: RegistrationCalendar | undefined =
    event.status === 'published'
      ? {
          href: icsHref(
            eventIcs({
              uid: event.eventId,
              title: event.title,
              startsAt: event.startsAt,
              endsAt: event.endsAt,
              ...(url ? { url } : {}),
              ...(inPerson && place ? { location: place } : {}),
            }),
          ),
          fileName: `${event.slug || 'etkinlik'}.ics`,
        }
      : undefined;
  const when = formatEventWhen(format, timing);
  const start = formatEventStart(format, event);
  const summary: RegistrationSummary = {
    title: event.title,
    startsAt: event.startsAt,
    timeZone: event.timeZone,
    when: [when, inPerson ? event.locationName : undefined].filter(Boolean).join(' · '),
    short: [start, inPerson ? event.locationName : undefined].filter(Boolean).join(' · '),
  };

  const note = cta.note ? <CtaStatus note={cta.note} line /> : undefined;
  const registrationTiming: RegistrationTiming = {
    startsAt: event.startsAt,
    endsAt: event.endsAt,
    timeZone: event.timeZone,
    registrationOpensAt: event.registrationOpensAt,
    registrationClosesAt: event.registrationClosesAt,
  };
  const slot = {
    approval: event.registrationMode === 'manual',
    timing: registrationTiming,
    summary,
    ...(calendar ? { calendar } : {}),
  };
  const primary = (): ReactNode => {
    if (cta.kind === 'register') {
      return (
        action?.({
          ...slot,
          waitlist: cta.waitlist,
          full: cta.note?.key === 'full',
          note,
        }) ?? note
      );
    }
    if (cta.kind === 'closed') {
      // Yeni kayıt yok; kaydı olan okur yine biletine gider (K02).
      return (
        action?.({ ...slot, waitlist: false, full: true, closed: cta.note }) ?? (
          <CtaStatus note={cta.note} />
        )
      );
    }
    if (cta.kind === 'calendar' && calendar) {
      return (
        <>
          <span data-slot="cta-action" className="flex">
            <a
              href={calendar.href}
              download={calendar.fileName}
              className={buttonVariants({ variant: 'default' })}
            >
              <CalendarPlusIcon aria-hidden="true" />
              {tDetail('addToCalendar')}
            </a>
          </span>
          {note}
        </>
      );
    }
    return <CtaStatus note={cta.note} />;
  };

  return (
    <EventDetailLayout
      head={url ? <JsonLd data={eventJsonLd(event, url, organizerUrl)} /> : null}
      back={{ href: EVENTS_PATH, label: t('listTitle') }}
      category={labelOr(tCategories, event.category)}
      date={{ startsAt: event.startsAt, timeZone: event.timeZone }}
      title={event.title}
      organizer={
        <Organizer
          name={event.organizer.name}
          href={organizerPath}
          seed={club?.clubId ?? event.organizer.slug}
          logoUrl={club?.org.logoUrl}
          verified={club?.claimed}
          university={club ? (club.university.shortName ?? club.university.name) : undefined}
        />
      }
      facts={
        <FactList>
          <Fact icon={CalendarIcon} label={tDetail('when')}>
            <time dateTime={event.startsAt} className="tabular-nums">
              {when}
            </time>
            {ended ? (
              <strong className="block font-semibold">{tDetail('notes.ended')}</strong>
            ) : null}
          </Fact>
          {inPerson && placeShort ? (
            <Fact icon={MapPinIcon} label={tDetail('where')}>
              {placeShort}
            </Fact>
          ) : null}
          {event.format !== 'in_person' ? (
            <Fact icon={VideoIcon} label={tDetail('online')}>
              {online ?? tDetail('onlineAfterRegistration')}
            </Fact>
          ) : null}
        </FactList>
      }
      media={
        <EventMedia
          src={event.coverUrl}
          alt={tDetail('coverAlt', { title: event.title })}
          seed={event.organizer.slug || event.organizer.name}
        />
      }
      cardLabel={tDetail('participation')}
      card={ended ? null : primary()}
      bar={ended ? undefined : { when: start, action: primary() }}
      secondary={
        url || (calendar && cta.kind !== 'calendar') ? (
          <>
            {url ? (
              <ShareButton
                url={url}
                title={event.title}
                label={tDetail('share')}
                copied={tDetail('linkCopied')}
                appearance="text"
              />
            ) : null}
            {calendar && cta.kind !== 'calendar' ? (
              <a
                href={calendar.href}
                download={calendar.fileName}
                className={buttonVariants({ variant: 'secondary', size: 'sm' })}
              >
                <CalendarPlusIcon aria-hidden="true" />
                {tDetail('addToCalendar')}
              </a>
            ) : null}
          </>
        ) : undefined
      }
    >
      {event.description.length > 0 || event.summary ? (
        <DetailSection id="event-about" title={tDetail('about')}>
          <ReadMore label={tDetail('readMore')}>
            {/* S1 `govde koro-detay__aciklama`: 17/26; son paragrafın alt boşluğu bölüm aralığına eklenmez. */}
            <div className="max-w-[38em] text-[17px] leading-[26px] [&>:last-child]:mb-0">
              {event.description.length > 0 ? (
                <RichText blocks={event.description} />
              ) : (
                <p>{event.summary}</p>
              )}
            </div>
          </ReadMore>
        </DetailSection>
      ) : null}
      {inPerson && place ? (
        <DetailSection id="event-location" title={tDetail('location')}>
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
            <p className="m-0 flex flex-col">
              <span className="text-[17px] leading-6 font-bold">{event.locationName ?? place}</span>
              {event.locationName ? (
                <span className="text-[15px] leading-[22px] text-muted-foreground">
                  {[event.address, club?.university.name, event.city].filter(Boolean).join(', ')}
                </span>
              ) : null}
            </p>
            <a
              href={mapSearchUrl(place)}
              target="_blank"
              rel="noopener noreferrer nofollow ugc"
              className="inline-flex min-h-11 items-center gap-1.5 rounded-full font-semibold text-primary no-underline hover:underline focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              {tDetail('openMap')}
              <ExternalLinkIcon aria-hidden="true" className="size-4" />
              <span className="sr-only"> {tDetail('newTab')}</span>
            </a>
          </div>
        </DetailSection>
      ) : null}
      {club ? (
        <DetailSection id="event-organizer" title={tDetail('organizer')}>
          <div className="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-x-4 gap-y-3 sm:grid-cols-[auto_minmax(0,1fr)_auto]">
            <Amblem
              name={club.org.name}
              seed={club.clubId}
              logoUrl={club.org.logoUrl}
              className="size-16 rounded-[18px] border-0 text-[22px]"
            />
            <div className="flex min-w-0 flex-col gap-1">
              <p className="m-0 text-lg leading-6">
                {organizerPath ? (
                  <Link
                    href={organizerPath}
                    className="inline-flex min-h-11 items-center font-bold text-foreground no-underline hover:underline"
                  >
                    {club.org.name}
                  </Link>
                ) : (
                  <span className="font-bold">{club.org.name}</span>
                )}
                {club.claimed ? (
                  <BadgeCheckIcon
                    role="img"
                    aria-label={tKoro('verified')}
                    className="ml-1.5 inline-block size-5 align-[-3px] text-primary"
                  />
                ) : null}
              </p>
              <p className="m-0 flex flex-wrap items-center gap-2 text-sm leading-5 text-muted-foreground">
                <span className="rounded-full bg-secondary px-2.5 py-1 text-[13px] font-semibold text-secondary-foreground">
                  {labelOr(tClubs, club.category)}
                </span>
                <span>{club.university.shortName ?? club.university.name}</span>
              </p>
              {club.org.description ? (
                <p className="mt-1 mb-0 line-clamp-3 text-[15px] leading-[22px] text-muted-foreground">
                  {club.org.description}
                </p>
              ) : null}
            </div>
            {follow ? (
              <div className="col-start-2 justify-self-start sm:col-start-3">{follow}</div>
            ) : null}
          </div>
        </DetailSection>
      ) : null}
    </EventDetailLayout>
  );
}
