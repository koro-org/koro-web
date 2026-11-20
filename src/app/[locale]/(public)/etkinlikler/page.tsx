import { getTranslations } from 'next-intl/server';
import { notFound } from 'next/navigation';

import { EventCardList } from '@/features/events/components/event-card-list';
import { EventFilterForm } from '@/features/events/components/event-filter-form';
import { searchEvents } from '@/features/events/data';
import { EVENT_FILTER_PARAMS, readEventFilters } from '@/features/events/filters';
import { ImportedEventsSection } from '@/features/imported-events/components/imported-event-list';
import { loadImportedEventsSection } from '@/features/imported-events/data';
import { importedQueryOf } from '@/features/imported-events/filters';
import { ListEmptyState } from '@/features/public/components/list-filter-form';
import { Pager } from '@/features/public/components/pager';
import { listFilterQuery } from '@/features/public/list-filters';
import { listPageMetadata, type ListPageProps, readListPage } from '@/features/public/list-page';
import { EVENTS_PATH } from '@/features/public/paths';

export const generateMetadata = (props: ListPageProps) =>
  listPageMetadata(props, EVENTS_PATH, 'events', Object.values(EVENT_FILTER_PARAMS));

/**
 * Yaklaşan public etkinlikler (en yakın başlangıç önce, cursor sayfalama); süzgeç adreste (WEB-069). İlk sayfanın
 * altında resmî sayfalardan otomatik toplanan etkinlikler ayrı bölümde (WEB-092; yalnız üniversite/tarih süzgeciyle).
 */
export default async function Page(props: ListPageProps) {
  const { locale, cursor, search } = await readListPage(props);
  const filters = readEventFilters(search);
  const query = listFilterQuery(filters, EVENT_FILTER_PARAMS);
  const importedQuery = cursor ? null : importedQueryOf(filters);
  const [page, imported] = await Promise.all([
    searchEvents(filters, cursor),
    importedQuery ? loadImportedEventsSection(importedQuery) : [],
  ]);
  if (!page) notFound();
  const t = await getTranslations();
  return (
    <main id="main">
      <h1>{t('events.listTitle')}</h1>
      <EventFilterForm filters={filters} locale={locale} />
      {page.items.length === 0 ? (
        <ListEmptyState path={EVENTS_PATH} filtered={Object.keys(query).length > 0} />
      ) : (
        <EventCardList events={page.items} />
      )}
      <Pager path={EVENTS_PATH} nextCursor={page.nextCursor} query={query} />
      <ImportedEventsSection events={imported} />
    </main>
  );
}
