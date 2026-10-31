import { getTranslations } from 'next-intl/server';
import { notFound } from 'next/navigation';

import { EmptyState } from '@/components/ui/empty-state';
import { EventCardList } from '@/features/events/components/event-card-list';
import { loadEventList } from '@/features/events/data';
import { Pager } from '@/features/public/components/pager';
import { listPageMetadata, type ListPageProps, readListPage } from '@/features/public/list-page';
import { EVENTS_PATH } from '@/features/public/paths';

export const generateMetadata = (props: ListPageProps) =>
  listPageMetadata(props, EVENTS_PATH, 'events');

/** Yaklaşan public etkinlikler (en yakın başlangıç önce, cursor sayfalama). */
export default async function Page(props: ListPageProps) {
  const { cursor } = await readListPage(props);
  const page = await loadEventList(cursor);
  if (!page) notFound();
  const t = await getTranslations();
  return (
    <main id="main">
      <h1>{t('events.listTitle')}</h1>
      {page.items.length === 0 ? (
        <EmptyState title={t('public.empty')} />
      ) : (
        <EventCardList events={page.items} />
      )}
      <Pager path={EVENTS_PATH} nextCursor={page.nextCursor} />
    </main>
  );
}
