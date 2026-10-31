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
  getListMyHiddenPostsUrl,
  type listMyHiddenPostsResponse,
} from '@/lib/api/generated/endpoints/feed/feed';
import { HIDDEN_POSTS_PATH } from '@/lib/routes';

export const generateMetadata = appTitle('hiddenPosts');

/**
 * Akışımdan gizlediklerim (`listMyHiddenPosts`, WEB-038, Q-35): en son gizlenen önce; her satırda "Akışımda yeniden
 * göster" (`unhidePost`). Geri alınan gönderi sayfa yenilenince listeden çıkar. Artık göremediğim gönderiyi Go atlar.
 */
export default async function Page(props: ListPageProps) {
  const { cursor } = await readMineList(props);
  const [t, page] = await Promise.all([
    getTranslations('feed'),
    fetchMine<listMyHiddenPostsResponse>(getListMyHiddenPostsUrl({ cursor })),
  ]);
  return (
    <main id="main">
      <h1>{t('hiddenTitle')}</h1>
      <FeedNav current={HIDDEN_POSTS_PATH} />
      <p>{t('hiddenIntro')}</p>
      {page.items.length > 0 ? (
        <PostList items={page.items} hide="undo" />
      ) : (
        <EmptyState title={t('hiddenEmpty')} />
      )}
      <Pager path={HIDDEN_POSTS_PATH} nextCursor={page.next_cursor} />
    </main>
  );
}
