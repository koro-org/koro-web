import {
  ArrowRightIcon,
  CalendarPlusIcon,
  CircleAlertIcon,
  CheckIcon,
  ExternalLinkIcon,
  MapPinIcon,
  VideoIcon,
} from 'lucide-react';
import { getFormatter, getLocale, getTranslations } from 'next-intl/server';
import type { ReactNode } from 'react';

import { buttonVariants } from '@/components/ui/button';
import { UcSes } from '@/components/ui/uc-ses';
import {
  dayKey,
  eventIcs,
  formatEventDay,
  formatEventTime,
  icsHref,
  mapSearchUrl,
} from '@/features/events/detail';
import { eventKey } from '@/features/events/key';
import { safeExternalUrl } from '@/features/public/text';
import { cancelWindow, onlineUrlOf } from '@/features/registration/viewer-state';
import { Link } from '@/i18n/navigation';
import type { EventDTO, EventFormDTO, RegistrationSelfDTO } from '@/lib/api/generated/model';
import { signedInEventPath } from '@/lib/routes';
import { cn } from '@/lib/utils';

import { answerLabels, answerRows, consentRows } from '../answers';
import { canCancel, type TicketState, ticketState } from '../ticket-state';
import { TicketChip, type TicketChipTone } from './ticket-chip';
import { CancelRegistration, TicketMailActions, TicketProvider, TicketStub } from './ticket-client';

/**
 * Bilet ve kayıt ayrıntısı (koro-design B18 "dikey bilet", WEB-110; `getMyRegistration`). Solda dikey bilet: mor üst
 * sayfa (etkinlik, düzenleyen, tarih, saat, yer, bilet sahibi) + koçan (onaylıda QR, bekleme/onay bekleniyor/katıldın/iptal
 * durumunda kısa metin). Sağda durum rozeti, onaylı bilette eylemler (takvime ekle, konum, yeniden gönder, yenile) ve
 * katlanır "Kayıt bilgisi" (durum, kayıt tarihi, yanıtlar; özel nitelikli yanıtlar yalnız sahibine, Go okumayı
 * denetim kaydına yazar) + kayıttan çıkış ("Kaydı iptal et" / "Onay talebini geri çek" / "Bekleme listesinden çık").
 *
 * WEB-175: gece yarısını geçen etkinlikte tarih iki günü de yazar (K07); harita hedefi salon + adres + şehirdir, adres
 * bilinmiyorsa salon adı kesin konum gibi sunulmaz, "Etkinlik sayfası"na dönülür (K08); onaylı katılımcıya toplantı
 * adresi "Çevrim içi katıl" olur (K01); onaylı kaydın iptali kulübün son iptal anına ve başlangıca kadar (K06). Bu üçü
 * etkinliğin oturumlu okumasından (`event`); okunamazsa bilet yine çizilir.
 */
export async function TicketPage({
  registration: r,
  form,
  holder,
  event: detail = null,
  now,
}: {
  registration: RegistrationSelfDTO;
  form: EventFormDTO | null;
  /** Bilet sahibinin adı (`getMe`). */
  holder: string;
  /** Etkinliğin oturumlu okuması (`getEvent`; adres, şehir, toplantı adresi, son iptal anı). */
  event?: EventDTO | null;
  /** İstek anı (iptal penceresi). */
  now: number;
}) {
  const [t, statuses, format, locale] = await Promise.all([
    getTranslations('tickets.detail'),
    getTranslations('myEvents.statuses'),
    getFormatter(),
    getLocale(),
  ]);
  const state = ticketState(r);
  const { event } = r;
  const timeZone = event.display_timezone;
  const start = new Date(event.starts_at);
  const end = event.ends_at ? new Date(event.ends_at) : undefined;
  const time = (value: Date) => formatEventTime(format, value, timeZone);
  const timeText = end ? `${time(start)}–${time(end)}` : time(start);
  // Gece yarısını geçen bitiş (K07): "Per 31 Ara – Cum 1 Oca", saat "23:30–01:15".
  const dateText =
    end && dayKey(format, start, timeZone) !== dayKey(format, end, timeZone)
      ? `${formatEventDay(format, start, timeZone)} – ${formatEventDay(format, end, timeZone)}`
      : formatEventDay(format, start, timeZone);
  const inPerson = detail?.format !== 'online';
  const facts: [string, ReactNode][] = [
    [t('date'), dateText],
    [t('time'), timeText],
    ...(event.location_name && inPerson
      ? [[t('place'), event.location_name] as [string, ReactNode]]
      : []),
    [t('holder'), holder],
  ];
  // Harita ve takvim konumu salon + adres + şehir (K08). Adres ve şehir yoksa salon adı tek başına harita hedefi olmaz.
  const located = inPerson && Boolean(detail?.address || detail?.city);
  const place = [event.location_name, detail?.address, detail?.city].filter(Boolean).join(', ');
  const joinUrl = detail ? safeExternalUrl(onlineUrlOf(detail)) : undefined;
  const eventHref = signedInEventPath(eventKey(event.event_id, event.slug));
  const exit = cancelWindow(
    {
      startsAt: event.starts_at,
      cancelDeadlineAt: detail?.cancel_deadline_at || undefined,
      timeZone,
    },
    now,
  );
  const cancellable = canCancel(r) && (r.status !== 'confirmed' || exit.open);

  const labels = answerLabels(r.answered_form, form);
  const rows = [
    ...answerRows(labels, r.answers, locale),
    ...answerRows(labels, r.answers_sensitive, locale),
    ...consentRows(form, r.consent_snapshot),
  ];

  const chip: Record<TicketState, { tone: TicketChipTone; label: string }> = {
    ticket: { tone: 'kayitli', label: t('status.confirmed') },
    confirmed: { tone: 'kayitli', label: t('status.confirmed') },
    waitlisted: { tone: 'bekleme', label: t('status.waitlisted') },
    pending: { tone: 'bekleme', label: t('status.pending') },
    attended: { tone: 'kayitli', label: t('status.attended') },
    eventCancelled: { tone: 'iptal', label: t('status.eventCancelled') },
    closed: { tone: 'bekleme', label: statuses(r.status) },
  };

  const muted = state === 'attended' || state === 'eventCancelled' || state === 'closed';
  const waiting = state === 'waitlisted' || state === 'pending' || state === 'confirmed';
  const calendar =
    state === 'ticket' && event.status === 'published'
      ? icsHref(
          eventIcs({
            uid: event.event_id,
            title: event.title,
            startsAt: event.starts_at,
            ...(event.ends_at ? { endsAt: event.ends_at } : {}),
            ...(inPerson && place ? { location: place } : {}),
          }),
        )
      : undefined;

  const body = (
    <div className="grid grid-cols-1 gap-6 pb-4 min-[900px]:grid-cols-[minmax(0,440px)_minmax(0,1fr)] min-[900px]:items-start min-[900px]:gap-14 min-[900px]:pt-4">
      <div role="group" aria-label={t('ticketLabel')} className="flex max-w-110 flex-col gap-2.5">
        <div
          className={cn(
            'flex flex-col gap-2 rounded-t-koro-sayfa-dis rounded-b-koro-sayfa-sirt p-6',
            muted ? 'bg-koro-gece-yumusak text-koro-mor-ustu' : 'bg-koro-mor text-koro-mor-ustu',
          )}
        >
          <p className="m-0 text-2xl leading-7 font-bold tracking-[-0.02em]">{event.title}</p>
          {event.org ? <p className="m-0 text-sm leading-5">{event.org.name}</p> : null}
          <dl className="m-0 mt-3 flex flex-wrap gap-x-6 gap-y-3">
            {facts.map(([label, value]) => (
              <div key={label} className="flex flex-col gap-0.5">
                <dt className="text-xs leading-4">{label}</dt>
                <dd className="m-0 text-base leading-5 font-semibold tabular-nums">{value}</dd>
              </div>
            ))}
          </dl>
        </div>
        <div
          className={cn(
            'flex flex-col items-center gap-3 rounded-t-koro-sayfa-sirt rounded-b-koro-sayfa-dis p-6 text-center',
            state === 'ticket'
              ? 'bg-koro-mandalina text-koro-mandalina-ustu'
              : 'bg-secondary text-secondary-foreground',
          )}
        >
          {state === 'ticket' ? (
            <TicketStub />
          ) : waiting ? (
            <>
              <UcSes empty className="w-24 text-muted-foreground" />
              <p className="m-0 text-[15px] leading-5 font-bold">
                {state === 'waitlisted' ? t('waitlist') : t('pending')}
              </p>
              <p className="m-0 max-w-[22em] text-[15px] leading-[22px]">
                {state === 'waitlisted'
                  ? r.waitlist_position !== null
                    ? t('waitlistNote', { position: r.waitlist_position })
                    : t('waitlistNoteNoPosition')
                  : t('pendingNote')}
              </p>
            </>
          ) : (
            <>
              {state === 'attended' ? (
                <CheckIcon aria-hidden="true" className="size-10" />
              ) : (
                <CircleAlertIcon aria-hidden="true" className="size-10" />
              )}
              <p className="m-0 text-[15px] leading-5 font-bold">
                {state === 'attended'
                  ? t('attended')
                  : state === 'eventCancelled'
                    ? t('eventCancelled')
                    : statuses(r.status)}
              </p>
            </>
          )}
        </div>
      </div>

      <div className="flex min-w-0 flex-col gap-5">
        <p className="m-0 flex">
          <TicketChip tone={chip[state].tone}>{chip[state].label}</TicketChip>
        </p>
        {state === 'ticket' ? (
          <div className="flex flex-wrap gap-2">
            {calendar ? (
              <a
                href={calendar}
                download={`${event.slug || 'etkinlik'}.ics`}
                className={buttonVariants({ variant: 'secondary', size: 'sm' })}
              >
                <CalendarPlusIcon aria-hidden="true" />
                {t('addToCalendar')}
              </a>
            ) : null}
            {joinUrl ? (
              <a
                href={joinUrl}
                target="_blank"
                rel="noopener noreferrer nofollow ugc"
                className={buttonVariants({ size: 'sm' })}
              >
                <VideoIcon aria-hidden="true" />
                {t('joinOnline')}
                <ExternalLinkIcon aria-hidden="true" />
                <span className="sr-only"> {t('newTab')}</span>
              </a>
            ) : null}
            {located ? (
              <a
                href={mapSearchUrl(place)}
                target="_blank"
                rel="noopener noreferrer"
                className={buttonVariants({ variant: 'secondary', size: 'sm' })}
              >
                <MapPinIcon aria-hidden="true" />
                {t('location')}
                <ExternalLinkIcon aria-hidden="true" />
                <span className="sr-only"> {t('newTab')}</span>
              </a>
            ) : (
              <Link
                href={eventHref}
                className={buttonVariants({ variant: 'secondary', size: 'sm' })}
              >
                {t('eventPage')}
                <ArrowRightIcon aria-hidden="true" />
              </Link>
            )}
            <TicketMailActions registrationId={r.registration_id} />
          </div>
        ) : null}
        <details className="group rounded-[20px] ring-[1.5px] ring-border ring-inset">
          <summary className="flex min-h-13 cursor-pointer list-none items-center rounded-[20px] px-5 font-bold after:ml-auto after:size-2.5 after:rotate-45 after:border-r-2 after:border-b-2 after:border-current after:content-[''] group-open:after:-rotate-135 [&::-webkit-details-marker]:hidden">
            {t('registration')}
          </summary>
          <dl className="m-0 grid gap-3 px-5 pb-4">
            <InfoRow label={t('statusLabel')}>{chip[state].label}</InfoRow>
            <InfoRow label={t('createdAt')}>
              <time dateTime={r.created_at}>
                {format.dateTime(new Date(r.created_at), { dateStyle: 'medium' })}
              </time>
            </InfoRow>
            {rows.map((row) => (
              <InfoRow key={row.key} label={row.label}>
                {row.value.kind === 'bool' ? t(row.value.value ? 'yes' : 'no') : row.value.text}
              </InfoRow>
            ))}
          </dl>
          {cancellable ? (
            <CancelRegistration
              registrationId={r.registration_id}
              status={r.status}
              {...(r.status === 'confirmed' && exit.until ? { until: exit.until } : {})}
            />
          ) : null}
        </details>
      </div>
    </div>
  );

  return state === 'ticket' ? (
    <TicketProvider registrationId={r.registration_id}>{body}</TicketProvider>
  ) : (
    body
  );
}

function InfoRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex justify-between gap-4 text-[15px] leading-[22px]">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="m-0 text-right font-semibold">{children}</dd>
    </div>
  );
}
