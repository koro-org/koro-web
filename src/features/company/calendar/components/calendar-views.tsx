'use client';

import { HandshakeIcon } from 'lucide-react';
import { useFormatter, useTranslations } from 'next-intl';
import { type KeyboardEvent, type MouseEvent, useRef, useState } from 'react';

import { TakvimYapragi } from '@/components/koro/takvim-yapragi';
import { DurumCipi } from '@/components/koro/panel/panel-p2';
import { ikincilClassName } from '@/components/koro/panel/sayfa';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { StageChip, StageDot } from '@/features/company/pipeline/components/pipeline-forms';
import type { TrackingSummary } from '@/features/company/pipeline/tracking';
import { Link } from '@/i18n/navigation';
import { cn } from '@/lib/utils';

import { CALENDAR_TIME_ZONE, type CalendarEvent, CELL_LIMIT, moveDay } from '../model';

/**
 * Takvimin üç görünümü (WEB-186; tasarım §6.2): Ay ızgarası, Hafta (saat ızgarası yok, gün sütunlarında liste) ve gün
 * başlıklı Liste. Etkinlik bağlantısı adreste `?secili=<id>` taşır (JS'siz ve yeni sekmede çalışır); JS açıkken tıklama
 * gezinmeden yan paneli açar (`onSelect`). Günler "YYYY-MM-DD" (Türkiye saati); gün adı ve tarih UTC öğlenle
 * biçimlenir (saat dilimi günü kaydırmaz), saat Türkiye saatiyle. İşaretler (WEB-188, `listCompanyCalendar`): izleniyorsa
 * aşama noktası ya da çipi, yöneticide "Sponsorsun" ve "Paket var".
 */
export type SelectEvent = (id: string) => void;
export type EventHref = (id: string) => { pathname: string; query: Record<string, string> };

type Shared = {
  byDay: ReadonlyMap<string, readonly CalendarEvent[]>;
  today: string;
  href: EventHref;
  onSelect: SelectEvent;
  /** Etkinlik kimliği → izleme özeti (WEB-187/188): çipte aşama noktası, kartta aşama çipi. */
  tracking: Readonly<Record<string, TrackingSummary>>;
};

const dayDate = (day: string) => new Date(`${day}T12:00:00Z`);

/** Düz tıklamada gezinme yerine paneli aç; değiştirici tuşlu ya da orta tık yeni sekme davranışında kalır. */
function selectOnClick(event: MouseEvent<HTMLAnchorElement>, id: string, onSelect: SelectEvent) {
  if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
    return;
  }
  event.preventDefault();
  onSelect(id);
}

function useEventTime() {
  const format = useFormatter();
  return (event: CalendarEvent) =>
    format.dateTime(new Date(event.startsAt), {
      hour: '2-digit',
      minute: '2-digit',
      timeZone: CALENDAR_TIME_ZONE,
    });
}

/**
 * Etkinlik çipi (ay hücresi, "+N daha" listesi): saat ve işaretler üstte, altında en çok iki satır başlık (WEB-206);
 * izleniyorsa aşama noktası (ekran okuyucuya "İzleniyor: <aşama>"), şirket sponsorsa küçük el sıkışma simgesi (ekran
 * okuyucuya "Sponsorsun").
 */
function EventChip({
  event,
  href,
  onSelect,
  tracked,
}: {
  event: CalendarEvent;
  href: EventHref;
  onSelect: SelectEvent;
  tracked: TrackingSummary | undefined;
}) {
  const t = useTranslations('company.calendar');
  const tPipeline = useTranslations('company.pipeline');
  const time = useEventTime()(event);
  return (
    <Link
      href={href(event.id)}
      scroll={false}
      data-event-id={event.id}
      onClick={(e) => selectOnClick(e, event.id, onSelect)}
      className={cn(
        'grid min-h-11 min-w-0 grid-cols-[1fr_auto] items-center gap-x-1.5 rounded-lg bg-muted px-1.5 py-1 text-[13px] leading-[18px] text-foreground no-underline',
        'hover:bg-accent focus-visible:outline-3 focus-visible:outline-offset-1 focus-visible:outline-ring',
      )}
    >
      <span className="font-semibold tabular-nums">{time}</span>
      <span title={event.title} className="col-span-2 row-start-2 line-clamp-2">
        {event.title}
      </span>
      {tracked || event.sponsored ? (
        <span className="col-start-2 row-start-1 flex items-center gap-1">
          {event.sponsored ? (
            <>
              <HandshakeIcon aria-hidden="true" className="size-3.5 text-success" />
              <span className="sr-only">{t('marks.sponsored')}</span>
            </>
          ) : null}
          {tracked ? (
            <>
              <StageDot stage={tracked.stage} className="size-2" />
              <span className="sr-only">
                {tPipeline('tracking.trackedAs', { stage: tPipeline(`stages.${tracked.stage}`) })}
              </span>
            </>
          ) : null}
        </span>
      ) : null}
    </Link>
  );
}

/**
 * Ay görünümü: Pazartesi başlangıçlı 6 haftalık ızgara (`role="grid"`). Klavye: ızgaraya tek sekme durağı (seçili gün),
 * oklar gün/hafta, Home/End haftanın başı/sonu; Enter ya da Boşluk günün ilk etkinliğine geçer, Sekme günün
 * etkinliklerinde ilerler. Hücrede en çok `CELL_LIMIT` etkinlik, fazlası "+N daha" (o günün tam listesi açılır
 * pencerede). Bugün vurgulu (`aria-current="date"`), ay dışı ve geçmiş günler soluk.
 */
export function MonthGrid({
  days,
  month,
  labelledBy,
  ...shared
}: Shared & { days: readonly string[]; month: string; labelledBy: string }) {
  const t = useTranslations('company.calendar');
  const format = useFormatter();
  const table = useRef<HTMLTableElement>(null);
  const initial = days.includes(shared.today) ? shared.today : `${month}-01`;
  const [focusDay, setFocusDay] = useState(initial);
  // Pencere Pazartesi'den başlayan tam haftalardır (`calendarWindow`).
  const weeks = days.flatMap((day, i) => (i % 7 === 0 ? [days.slice(i, i + 7)] : []));

  const onKeyDown = (event: KeyboardEvent<HTMLTableElement>) => {
    const cell = event.target instanceof HTMLElement ? event.target : null;
    const day = cell?.dataset.day;
    if (!cell || !day || cell.tagName !== 'TD') return;
    if (event.key === 'Enter' || event.key === ' ') {
      const first = cell.querySelector<HTMLElement>('a, button');
      if (first) {
        event.preventDefault();
        first.focus();
      }
      return;
    }
    const next = moveDay(day, event.key);
    if (!next || !days.includes(next)) return;
    event.preventDefault();
    setFocusDay(next);
    table.current?.querySelector<HTMLElement>(`td[data-day="${next}"]`)?.focus();
  };

  return (
    <table
      ref={table}
      role="grid"
      aria-labelledby={labelledBy}
      onKeyDown={onKeyDown}
      className="w-full table-fixed border-collapse"
    >
      <thead>
        <tr>
          {weeks[0]!.map((day) => (
            <th
              key={day}
              scope="col"
              abbr={format.dateTime(dayDate(day), { weekday: 'long', timeZone: 'UTC' })}
              className="pb-2 text-left text-[13px] leading-[18px] font-semibold text-muted-foreground"
            >
              {format.dateTime(dayDate(day), { weekday: 'short', timeZone: 'UTC' })}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {weeks.map((week) => (
          <tr key={week[0]}>
            {week.map((day) => {
              const events = shared.byDay.get(day) ?? [];
              const outside = !day.startsWith(month);
              const past = day < shared.today;
              const isToday = day === shared.today;
              const shown = events.slice(0, CELL_LIMIT);
              const more = events.length - shown.length;
              const full = format.dateTime(dayDate(day), {
                weekday: 'long',
                day: 'numeric',
                month: 'long',
                timeZone: 'UTC',
              });
              return (
                <td
                  key={day}
                  data-day={day}
                  tabIndex={day === focusDay ? 0 : -1}
                  aria-current={isToday ? 'date' : undefined}
                  onFocus={(e) => {
                    if (e.target === e.currentTarget) setFocusDay(day);
                  }}
                  className={cn(
                    'h-32 border border-border p-1.5 align-top',
                    'focus-visible:outline-3 focus-visible:-outline-offset-3 focus-visible:outline-ring',
                    (outside || past) && 'bg-muted/40',
                  )}
                >
                  <div className="flex min-w-0 flex-col gap-1">
                    <span
                      className={cn(
                        'inline-flex size-7 items-center justify-center rounded-full text-[13px] font-semibold tabular-nums',
                        isToday && 'bg-primary text-primary-foreground',
                        !isToday && (outside || past) && 'text-muted-foreground',
                      )}
                    >
                      <span aria-hidden="true">{Number(day.slice(8, 10))}</span>
                      <span className="sr-only">
                        {full}
                        {isToday ? `, ${t('today')}` : ''}
                        {`, ${t('eventCount', { count: events.length })}`}
                      </span>
                    </span>
                    {shown.length > 0 ? (
                      <ul className="m-0 flex list-none flex-col gap-1 p-0">
                        {shown.map((event) => (
                          <li key={event.id} className="min-w-0">
                            <EventChip
                              event={event}
                              href={shared.href}
                              onSelect={shared.onSelect}
                              tracked={shared.tracking[event.id]}
                            />
                          </li>
                        ))}
                      </ul>
                    ) : null}
                    {more > 0 ? (
                      <DayMore day={day} title={full} events={events} {...shared} more={more} />
                    ) : null}
                  </div>
                </td>
              );
            })}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** "+N daha": o günün bütün etkinlikleri açılır pencerede (başlıkta gün). */
function DayMore({
  day,
  title,
  events,
  more,
  href,
  onSelect,
  tracking,
}: Shared & { day: string; title: string; events: readonly CalendarEvent[]; more: number }) {
  const t = useTranslations('company.calendar');
  const [open, setOpen] = useState(false);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={t('moreLabel', { date: title, count: more })}
          className="inline-flex min-h-11 w-fit items-center rounded-lg px-2 text-[13px] font-semibold text-primary hover:bg-accent focus-visible:outline-3 focus-visible:outline-ring lg:min-h-7"
        >
          {t('more', { count: more })}
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="flex w-72 flex-col gap-2">
        <p id={`gun-${day}-baslik`} className="m-0 font-semibold">
          {title}
        </p>
        <ul aria-labelledby={`gun-${day}-baslik`} className="m-0 flex list-none flex-col gap-1 p-0">
          {events.map((event) => (
            <li key={event.id} className="min-w-0">
              <EventChip
                event={event}
                href={href}
                tracked={tracking[event.id]}
                onSelect={(id) => {
                  setOpen(false);
                  onSelect(id);
                }}
              />
            </li>
          ))}
        </ul>
      </PopoverContent>
    </Popover>
  );
}

/**
 * Kart (hafta sütunu ve liste satırı; başlık h4): saat, başlık, düzenleyen · üniversite · şehir; işaretler: bitti,
 * izleme aşaması (gecikmiş adımla), "Sponsorsun" ve "Paket var" (yalnız yöneticide gelir).
 */
function EventRow({
  event,
  href,
  onSelect,
  tracked,
}: {
  event: CalendarEvent;
  href: EventHref;
  onSelect: SelectEvent;
  tracked: TrackingSummary | undefined;
}) {
  const t = useTranslations('company.calendar');
  const tPipeline = useTranslations('company.pipeline');
  const time = useEventTime()(event);
  const place = event.format === 'online' ? t('online') : event.city;
  const marks =
    event.status !== 'published' || tracked || event.sponsored || event.hasOpenOfferings;
  return (
    <article className="relative flex min-w-0 flex-col gap-1 rounded-xl bg-card px-3 py-2.5 ring-1 ring-border ring-inset has-[a:focus-visible]:outline-3 has-[a:focus-visible]:outline-offset-2 has-[a:focus-visible]:outline-ring hover:ring-input">
      <p className="m-0 text-[13px] leading-[18px] font-semibold text-muted-foreground tabular-nums">
        {time}
      </p>
      <h4 className="m-0 text-[15px] leading-[22px] font-semibold">
        <Link
          href={href(event.id)}
          scroll={false}
          data-event-id={event.id}
          onClick={(e) => selectOnClick(e, event.id, onSelect)}
          className='text-foreground no-underline outline-none after:absolute after:inset-0 after:rounded-xl after:content-[""] hover:text-primary'
        >
          {event.title}
        </Link>
      </h4>
      <p className={ikincilClassName}>
        {[event.host.name, event.host.university, place].filter(Boolean).join(' · ')}
      </p>
      {marks ? (
        <p className="m-0 flex flex-wrap gap-1.5">
          {event.status !== 'published' ? (
            <DurumCipi ton="notr">{t(`status.${event.status}`)}</DurumCipi>
          ) : null}
          {tracked ? <StageChip stage={tracked.stage} /> : null}
          {tracked?.overdue ? <DurumCipi ton="uyari">{tPipeline('overdueStep')}</DurumCipi> : null}
          {event.sponsored ? <DurumCipi ton="basari">{t('marks.sponsored')}</DurumCipi> : null}
          {event.hasOpenOfferings ? (
            <DurumCipi ton="vurgu">{t('marks.offerings')}</DurumCipi>
          ) : null}
        </p>
      ) : null}
    </article>
  );
}

/** Gün başlığı (h3; dönem başlığı h2): "Bugün" ya da gün adı, altında tarih. */
function DayHeading({ day, today, id }: { day: string; today: string; id: string }) {
  const t = useTranslations('company.calendar');
  const format = useFormatter();
  return (
    <h3 id={id} className="m-0 flex flex-col text-[13px] leading-[18px] font-normal">
      <strong className="text-[15px] leading-[22px] font-semibold text-foreground">
        {day === today
          ? t('today')
          : format.dateTime(dayDate(day), { weekday: 'long', timeZone: 'UTC' })}
      </strong>
      <span className="text-muted-foreground">
        {format.dateTime(dayDate(day), { day: 'numeric', month: 'long', timeZone: 'UTC' })}
      </span>
    </h3>
  );
}

/**
 * Hafta görünümü: yedi gün, 1280 px üstünde yan yana sütun, altında gün gün liste (yatay kaydırma yok). Etkinliksiz
 * gün "Etkinlik yok" der ve yalnız metni kadar yer tutar; kalan genişlik etkinlikli günlerin (WEB-206).
 */
export function WeekColumns({ days, ...shared }: Shared & { days: readonly string[] }) {
  const t = useTranslations('company.calendar');
  return (
    <ol className="m-0 grid list-none grid-cols-1 gap-4 p-0 xl:grid-cols-[repeat(7,minmax(0,auto))] xl:gap-2">
      {days.map((day) => {
        const events = shared.byDay.get(day) ?? [];
        const id = `hafta-${day}`;
        return (
          <li
            key={day}
            aria-current={day === shared.today ? 'date' : undefined}
            className={cn(
              'flex min-w-0 flex-col gap-2 rounded-2xl p-2',
              day === shared.today && 'bg-muted',
            )}
          >
            <DayHeading day={day} today={shared.today} id={id} />
            {events.length > 0 ? (
              <ul aria-labelledby={id} className="m-0 flex list-none flex-col gap-2 p-0">
                {events.map((event) => (
                  <li key={event.id} className="min-w-0">
                    <EventRow
                      event={event}
                      href={shared.href}
                      onSelect={shared.onSelect}
                      tracked={shared.tracking[event.id]}
                    />
                  </li>
                ))}
              </ul>
            ) : (
              <p className={ikincilClassName}>{t('noEventsDay')}</p>
            )}
          </li>
        );
      })}
    </ol>
  );
}

/**
 * Liste görünümü (ve dar ekranda ay): yalnız etkinlikli günler, gün başlığında küçük takvim yaprağı, satırlar başlangıç
 * sırasıyla; hiç yoksa tek cümle. `idPrefix` aynı sayfada iki liste olursa kimlikleri ayırır.
 */
export function DayList({
  days,
  idPrefix,
  ...shared
}: Shared & { days: readonly string[]; idPrefix: string }) {
  const t = useTranslations('company.calendar');
  const withEvents = days.filter((day) => (shared.byDay.get(day)?.length ?? 0) > 0);
  if (withEvents.length === 0) return <p className={ikincilClassName}>{t('noEventsPeriod')}</p>;
  return (
    <ol className="m-0 flex list-none flex-col gap-6 p-0">
      {withEvents.map((day) => {
        const id = `${idPrefix}-${day}`;
        return (
          <li
            key={day}
            className="flex min-w-0 flex-col gap-3 sm:grid sm:grid-cols-[minmax(0,10rem)_minmax(0,1fr)] sm:gap-4"
          >
            <div className="flex items-center gap-3 sm:items-start">
              <TakvimYapragi date={`${day}T12:00:00Z`} timeZone="UTC" size="xs" decorative />
              <DayHeading day={day} today={shared.today} id={id} />
            </div>
            <ul
              aria-labelledby={id}
              className="m-0 grid list-none grid-cols-1 gap-2 p-0 md:grid-cols-2"
            >
              {shared.byDay.get(day)!.map((event) => (
                <li key={event.id} className="min-w-0">
                  <EventRow
                    event={event}
                    href={shared.href}
                    onSelect={shared.onSelect}
                    tracked={shared.tracking[event.id]}
                  />
                </li>
              ))}
            </ul>
          </li>
        );
      })}
    </ol>
  );
}
