import { getTranslations } from 'next-intl/server';

import { EmptyState } from '@/components/ui/empty-state';
import { fetchMine } from '@/features/me/server/fetch';
import { MeActionButton } from '@/features/me/components/me-action-button';
import { SectionNav } from '@/features/me/components/section-nav';
import { PAGE_SIZE, readMineList, UNREAD_PARAM } from '@/features/me/list';
import { appTitle } from '@/features/me/metadata';
import { NotificationList } from '@/features/notifications/components/notification-list';
import { Pager } from '@/features/public/components/pager';
import type { ListPageProps } from '@/features/public/list-page';
import {
  getListMyNotificationsUrl,
  type listMyNotificationsResponse,
} from '@/lib/api/generated/endpoints/notify/notify';
import { NOTIFICATIONS_PATH } from '@/lib/routes';

export const generateMetadata = appTitle('notifications');

/** Bildirimler: hepsi ya da `?okunmamis=1`; tek tek ya da tümünü okundu işaretleme. */
export default async function Page(props: ListPageProps) {
  const { cursor, flag } = await readMineList(props);
  const unread = flag(UNREAD_PARAM);
  const query: Record<string, string> = unread ? { [UNREAD_PARAM]: '1' } : {};
  const [t, page] = await Promise.all([
    getTranslations('notifications'),
    fetchMine<listMyNotificationsResponse>(
      getListMyNotificationsUrl({
        limit: PAGE_SIZE,
        cursor,
        ...(unread ? { unread_only: true } : {}),
      }),
    ),
  ]);
  const unreadHref = `${NOTIFICATIONS_PATH}?${UNREAD_PARAM}=1`;
  return (
    <main id="main">
      <h1>{t('title')}</h1>
      <SectionNav
        label={t('filterLabel')}
        current={unread ? unreadHref : NOTIFICATIONS_PATH}
        items={[
          { href: NOTIFICATIONS_PATH, label: t('all') },
          { href: unreadHref, label: t('unreadOnly') },
        ]}
      />
      {page.items.some((n) => !n.read_at) ? (
        <div className="mb-4">
          <MeActionButton action={{ kind: 'markAllNotificationsRead' }} label={t('markAllRead')} />
        </div>
      ) : null}
      {page.items.length > 0 ? (
        <NotificationList items={page.items} />
      ) : (
        <EmptyState title={t(unread ? 'emptyUnread' : 'empty')} />
      )}
      <Pager path={NOTIFICATIONS_PATH} nextCursor={page.next_cursor} query={query} />
    </main>
  );
}
