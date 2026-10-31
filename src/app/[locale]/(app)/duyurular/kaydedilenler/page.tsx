import { getTranslations } from 'next-intl/server';

import { EmptyState } from '@/components/ui/empty-state';
import { FeedNav } from '@/features/feed/components/feed-nav';
import { PostList } from '@/features/feed/components/post-list';
import { readMineList } from '@/features/me/list';
import { appTitle } from '@/features/me/metadata';
import { fetchMine } from '@/features/me/server/fetch';
import { Pager } from '@/features/public/components/pager';
import type { ListPageProps } from '@/features/public/list-page';
import {
  getListMySavedPostsUrl,
  type listMySavedPostsResponse,
} from '@/lib/api/generated/endpoints/feed/feed';
import { SAVED_POSTS_PATH } from '@/lib/routes';

export const generateMetadata = appTitle('savedPosts');

/** Kaydettiğim gönderiler (`listMySavedPosts`). Kaydı kaldırılan gönderi sayfa yenilenince listeden çıkar. */
export default async function Page(props: ListPageProps) {
  const { cursor } = await readMineList(props);
  const [t, page] = await Promise.all([
    getTranslations('feed'),
    fetchMine<listMySavedPostsResponse>(getListMySavedPostsUrl({ cursor })),
  ]);
  return (
    <main id="main">
      <h1>{t('savedTitle')}</h1>
      <FeedNav current={SAVED_POSTS_PATH} />
      {page.items.length > 0 ? (
        <PostList items={page.items} />
      ) : (
        <EmptyState title={t('savedEmpty')} />
      )}
      <Pager path={SAVED_POSTS_PATH} nextCursor={page.next_cursor} />
    </main>
  );
}
