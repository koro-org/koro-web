import {
  CalendarPlusIcon,
  CircleAlertIcon,
  CheckIcon,
  ExternalLinkIcon,
  MapPinIcon,
} from 'lucide-react';
import { getFormatter, getLocale, getTranslations } from 'next-intl/server';
import type { ReactNode } from 'react';

import { buttonVariants } from '@/components/ui/button';
import { UcSes } from '@/components/ui/uc-ses';
import { eventIcs, icsHref, mapSearchUrl } from '@/features/events/detail';
import type { EventFormDTO, RegistrationSelfDTO } from '@/lib/api/generated/model';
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
 * denetim kaydına yazar) + "Kaydı iptal et".
 */
export async function TicketPage({
  registration: r,
  form,
  holder,
}: {
  registration: RegistrationSelfDTO;
  form: EventFormDTO | null;
  /** Bilet sahibinin adı (`getMe`). */
  holder: string;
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
  const time = (value: Date) =>
    format.dateTime(value, { hour: '2-digit', minute: '2-digit', timeZone });
  const timeText = event.ends_at ? `${time(start)}–${time(new Date(event.ends_at))}` : time(start);
  const facts: [string, ReactNode][] = [
    [
      t('date'),
      format.dateTime(start, { weekday: 'short', day: 'numeric', month: 'short', timeZone }),
    ],
    [t('time'), timeText],
    ...(event.location_name ? [[t('place'), event.location_name] as [string, ReactNode]] : []),
    [t('holder'), holder],
  ];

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
            ...(event.location_name ? { location: event.location_name } : {}),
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
            {event.location_name ? (
              <a
                href={mapSearchUrl(event.location_name)}
                target="_blank"
                rel="noopener noreferrer"
                className={buttonVariants({ variant: 'secondary', size: 'sm' })}
              >
                <MapPinIcon aria-hidden="true" />
                {t('location')}
                <ExternalLinkIcon aria-hidden="true" />
                <span className="sr-only"> {t('newTab')}</span>
              </a>
            ) : null}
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
          {canCancel(r) ? <CancelRegistration registrationId={r.registration_id} /> : null}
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
