import { getTranslations } from 'next-intl/server';

import { BosDurum } from '@/components/koro/bos-durum';
import { wholePage } from '@/components/shell/whole-page';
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

/**
 * Duyurular › Kaydedilenler (koro-design B10 `adim=kaydedilen`, WEB-111; `listMySavedPosts`). Kaydı kaldırılan gönderi
 * sayfa yenilenince listeden çıkar. Tür çipleri yok: uç tür süzgeci almaz.
 */
async function Page(props: ListPageProps) {
  const { cursor } = await readMineList(props);
  const [t, page] = await Promise.all([
    getTranslations('feed'),
    fetchMine<listMySavedPostsResponse>(getListMySavedPostsUrl({ cursor })),
  ]);
  return (
    <>
      {page.items.length > 0 ? (
        <PostList items={page.items} />
      ) : (
        <BosDurum kind="start" title={t('savedEmpty')} />
      )}
      <Pager path={SAVED_POSTS_PATH} nextCursor={page.next_cursor} />
    </>
  );
}

export default wholePage(Page);
