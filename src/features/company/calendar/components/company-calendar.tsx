'use client';

import { useRef, useState } from 'react';

import type { InquiryAccess } from '@/features/club-inquiries/model';
import { TrackingBlock } from '@/features/company/pipeline/components/tracking-block';
import type { TrackingSummary } from '@/features/company/pipeline/tracking';

import type { CalendarEvent, CalendarView } from '../model';
import { groupByDay, SELECTED_PARAM } from '../model';
import { DayList, type EventHref, MonthGrid, WeekColumns } from './calendar-views';
import { EventPanel } from './event-panel';

/**
 * Takvimin istemci yarısı (WEB-186): görünüm + seçili etkinliğin yan paneli. Seçim adreste `?secili=<id>` (sunucu ilk
 * çizimde paneli açık verir; sonraki seçimler gezinmesiz `replaceState`, yönetim onay kuyruğu kalıbı). Panel kapanınca
 * odak açan bağlantıya döner. Ay görünümü 768 px altında gün listesine döner (tasarım §6.2 "mobilde liste
 * varsayılan"; noktalı mini takvim Semih'e soruldu).
 */
export function CompanyCalendar({
  orgId,
  view,
  days,
  period,
  today,
  events,
  tracking: initialTracking,
  selectedId,
  admin,
  inquiries,
  pathname,
  query,
  labelledBy,
}: {
  orgId: string;
  view: CalendarView;
  days: readonly string[];
  period: { start: string; end: string };
  today: string;
  events: readonly CalendarEvent[];
  /** Etkinlik kimliği → izleme özeti (WEB-187). */
  tracking: Readonly<Record<string, TrackingSummary>>;
  selectedId?: string;
  admin: boolean;
  /** Kurumlar arası yazışma açıksa yazabilme ipucu (WEB-189). */
  inquiries?: InquiryAccess;
  /** Sayfanın yolu ve geçerli sorgusu (seçimsiz): etkinlik bağlantıları `?secili=` ekler. */
  pathname: string;
  query: Record<string, string>;
  /** Dönem başlığının kimliği (ızgaranın adı). */
  labelledBy: string;
}) {
  const [selected, setSelected] = useState(selectedId);
  // İzleme özeti: panelde "İzlemeye al" ya da aşama değişince yerinde güncellenir (çipteki işaret).
  const [tracking, setTracking] = useState(initialTracking);
  const [trackingSource, setTrackingSource] = useState(initialTracking);
  if (trackingSource !== initialTracking) {
    setTrackingSource(initialTracking);
    setTracking(initialTracking);
  }
  const byDay = groupByDay(events, days);
  const current = events.find((event) => event.id === selected);
  const href: EventHref = (id) => ({ pathname, query: { ...query, [SELECTED_PARAM]: id } });

  // Paneli açan bağlantı: kapanınca odak ona döner (denetimli `YanPanel`'in tetikleyicisi yok, Radix kendisi döndürmez).
  const opener = useRef<HTMLElement | null>(null);

  const select = (id: string | undefined) => {
    setSelected(id);
    const url = new URL(window.location.href);
    if (id) url.searchParams.set(SELECTED_PARAM, id);
    else url.searchParams.delete(SELECTED_PARAM);
    window.history.replaceState(window.history.state, '', url);
  };

  const open = (id: string) => {
    opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    select(id);
  };

  const close = () => {
    const id = selected;
    select(undefined);
    // "+N daha" penceresindeki bağlantı kapanmış olabilir; adresten açıldıysa açan yok: görünen aynı etkinlik bağlantısı.
    const target =
      opener.current?.isConnected && opener.current.dataset.eventId === id
        ? opener.current
        : [...document.querySelectorAll<HTMLElement>(`[data-event-id="${id}"]`)].find(
            (el) => el.offsetParent !== null,
          );
    opener.current = null;
    if (target) requestAnimationFrame(() => target.focus());
  };

  const shared = { byDay, today, href, onSelect: open, tracking };
  const periodDays = days.filter((day) => day >= period.start && day <= period.end);

  return (
    <>
      {view === 'ay' ? (
        <>
          <div className="hidden xl:block">
            <MonthGrid
              days={days}
              month={period.start.slice(0, 7)}
              labelledBy={labelledBy}
              {...shared}
            />
          </div>
          <div className="xl:hidden">
            <DayList days={periodDays} idPrefix="ay-liste" {...shared} />
          </div>
        </>
      ) : view === 'hafta' ? (
        <WeekColumns days={days} {...shared} />
      ) : (
        <DayList days={days} idPrefix="liste" {...shared} />
      )}
      <EventPanel
        event={current}
        orgId={orgId}
        admin={admin}
        inquiries={inquiries}
        onClose={close}
        tracking={
          current ? (
            <TrackingBlock
              orgId={orgId}
              eventId={current.id}
              summary={tracking[current.id]}
              onChange={(summary) => setTracking((t) => ({ ...t, [current.id]: summary }))}
            />
          ) : null
        }
      />
    </>
  );
}
