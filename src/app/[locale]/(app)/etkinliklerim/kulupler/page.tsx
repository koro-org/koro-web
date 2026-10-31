import { getTranslations } from 'next-intl/server';

import { EmptyState } from '@/components/ui/empty-state';
import { EventCardList } from '@/features/events/components/event-card-list';
import { toSignedInEventCards } from '@/features/events/view';
import { fetchMine } from '@/features/me/server/fetch';
import { PAGE_SIZE, readMineList } from '@/features/me/list';
import { appTitle } from '@/features/me/metadata';
import { MyEventsNav } from '@/features/my-events/components/my-events-nav';
import { Pager } from '@/features/public/components/pager';
import type { ListPageProps } from '@/features/public/list-page';
import {
  getListMyClubEventsUrl,
  type listMyClubEventsResponse,
} from '@/lib/api/generated/endpoints/events/events';
import { MY_CLUB_EVENTS_PATH } from '@/lib/routes';

export const generateMetadata = appTitle('clubEvents');

/**
 * Üyesi olduğum ya da takip ettiğim kulüplerin yaklaşan etkinlikleri (`listMyClubEvents`; görünürlük Go'da, üyelere
 * özel olanlar dahil). Kart bağlantısı public etkinlik sayfasıdır; public olmayan etkinlikte o sayfa oturumlu
 * görünüme yönlendirir.
 */
export default async function Page(props: ListPageProps) {
  const { cursor } = await readMineList(props);
  const [t, page] = await Promise.all([
    getTranslations('myEvents'),
    fetchMine<listMyClubEventsResponse>(getListMyClubEventsUrl({ limit: PAGE_SIZE, cursor })),
  ]);
  const events = toSignedInEventCards(page.items);
  return (
    <main id="main">
      <h1>{t('clubEventsTitle')}</h1>
      <MyEventsNav current={MY_CLUB_EVENTS_PATH} />
      {events.length > 0 ? (
        <EventCardList events={events} />
      ) : (
        <EmptyState title={t('clubEventsEmpty')} />
      )}
      <Pager path={MY_CLUB_EVENTS_PATH} nextCursor={page.next_cursor} />
    </main>
  );
}
