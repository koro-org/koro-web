import { getTranslations } from 'next-intl/server';

import { EmptyState } from '@/components/ui/empty-state';
import { FeedNav, FOLLOWING_FEED_HREF } from '@/features/feed/components/feed-nav';
import { PostList } from '@/features/feed/components/post-list';
import { FOLLOWING_PARAM, readMineList } from '@/features/me/list';
import { appTitle } from '@/features/me/metadata';
import { fetchMine } from '@/features/me/server/fetch';
import { Pager } from '@/features/public/components/pager';
import type { ListPageProps } from '@/features/public/list-page';
import { type getFeedResponse, getGetFeedUrl } from '@/lib/api/generated/endpoints/feed/feed';
import { FEED_PATH } from '@/lib/routes';

export const generateMetadata = appTitle('feed');

/** Duyurular (`getFeed`): keşfet (görebildiğim her gönderi) ya da `?takip=1` (takip ettiğim/üyesi olduğum org'lar). */
export default async function Page(props: ListPageProps) {
  const { cursor, flag } = await readMineList(props);
  const following = flag(FOLLOWING_PARAM);
  const [t, page] = await Promise.all([
    getTranslations('feed'),
    fetchMine<getFeedResponse>(
      getGetFeedUrl({ cursor, tab: following ? 'following' : 'discover' }),
    ),
  ]);
  return (
    <main id="main">
      <h1>{t('title')}</h1>
      <FeedNav current={following ? FOLLOWING_FEED_HREF : FEED_PATH} />
      {page.items.length > 0 ? (
        <PostList items={page.items} hide="refresh" />
      ) : (
        <EmptyState title={t(following ? 'emptyFollowing' : 'empty')} />
      )}
      <Pager
        path={FEED_PATH}
        nextCursor={page.next_cursor}
        query={following ? { [FOLLOWING_PARAM]: '1' } : {}}
      />
    </main>
  );
}
