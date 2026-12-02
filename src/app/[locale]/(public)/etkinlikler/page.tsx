import { getTranslations } from 'next-intl/server';
import { notFound } from 'next/navigation';

import { dayKey } from '@/components/koro/dates';
import {
  AGENDA_TIME_ZONE,
  agendaWindow,
  groupByDay,
  MAX_WINDOWS,
  readWindowCount,
  WINDOW_PARAM,
} from '@/features/events/agenda';
import { loadEventAgenda, requestNow } from '@/features/events/agenda-data';
import { EventAgenda } from '@/features/events/components/event-agenda';
import { EventFilterForm } from '@/features/events/components/event-filter-form';
import {
  EVENT_FILTER_PARAMS,
  EVENT_LIST_PARAMS,
  readEventListFilters,
} from '@/features/events/filters';
import { listFilterQuery } from '@/features/public/list-filters';
import { listPageMetadata, type ListPageProps, readListPage } from '@/features/public/list-page';
import { EVENTS_PATH } from '@/features/public/paths';

export const generateMetadata = (props: ListPageProps) =>
  listPageMetadata(props, EVENTS_PATH, 'events', [...EVENT_LIST_PARAMS, WINDOW_PARAM]);

/**
 * Etkinlik keşfi (07 §4.1 HL; WEB-098): Koro etkinlikleri ve otomatik toplanan etkinlikler aynı kartla, 14 günlük tarih
 * penceresinde birleşik, gün başlıklarıyla. Filtre adreste (WEB-069 parametreleri + `tarih` çipi); "Daha fazla
 * göster" pencereyi uzatır (`pencere`), sayfa numarası yok. Gün ve "bugün" istek anında, Türkiye saatinde.
 */
export default async function Page(props: ListPageProps) {
  const { locale, search } = await readListPage(props);
  const now = await requestNow();
  const today = dayKey(now, AGENDA_TIME_ZONE);
  const { filters, preset } = readEventListFilters(search, now, AGENDA_TIME_ZONE);
  const count = readWindowCount(search);
  const window = agendaWindow({ from: filters.starts_from, to: filters.starts_to }, count, today);
  const agenda = await loadEventAgenda(filters, window);
  if (!agenda) notFound();
  const query = listFilterQuery(filters, EVENT_FILTER_PARAMS);
  const t = await getTranslations('events');
  return (
    <main id="main">
      <h1>{t('listTitle')}</h1>
      <EventFilterForm filters={filters} preset={preset} locale={locale} />
      <EventAgenda
        days={groupByDay(agenda.events, today)}
        today={today}
        filtered={Object.keys(query).length > 0 || preset !== undefined}
        more={
          agenda.hasMore && count < MAX_WINDOWS
            ? { pathname: EVENTS_PATH, query: { ...query, [WINDOW_PARAM]: String(count + 1) } }
            : undefined
        }
      />
    </main>
  );
}
