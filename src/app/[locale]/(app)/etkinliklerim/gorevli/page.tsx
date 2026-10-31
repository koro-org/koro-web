import { getTranslations } from 'next-intl/server';

import { EmptyState } from '@/components/ui/empty-state';
import { fetchMine } from '@/features/me/server/fetch';
import { PAGE_SIZE, readMineList } from '@/features/me/list';
import { appTitle } from '@/features/me/metadata';
import { MyEventsNav } from '@/features/my-events/components/my-events-nav';
import { StaffEventList } from '@/features/my-events/components/staff-event-list';
import { Pager } from '@/features/public/components/pager';
import type { ListPageProps } from '@/features/public/list-page';
import {
  getListMyStaffEventsUrl,
  type listMyStaffEventsResponse,
} from '@/lib/api/generated/endpoints/events/events';
import { MY_STAFF_EVENTS_PATH } from '@/lib/routes';

export const generateMetadata = appTitle('staffEvents');

/** Kapısında görevli olduğum yaklaşan etkinlikler (`listMyStaffEvents`). */
export default async function Page(props: ListPageProps) {
  const { cursor } = await readMineList(props);
  const [t, page] = await Promise.all([
    getTranslations('myEvents'),
    fetchMine<listMyStaffEventsResponse>(getListMyStaffEventsUrl({ limit: PAGE_SIZE, cursor })),
  ]);
  return (
    <main id="main">
      <h1>{t('staffEventsTitle')}</h1>
      <MyEventsNav current={MY_STAFF_EVENTS_PATH} />
      {page.items.length > 0 ? (
        <StaffEventList items={page.items} />
      ) : (
        <EmptyState title={t('staffEventsEmpty')} />
      )}
      <Pager path={MY_STAFF_EVENTS_PATH} nextCursor={page.next_cursor} />
    </main>
  );
}
