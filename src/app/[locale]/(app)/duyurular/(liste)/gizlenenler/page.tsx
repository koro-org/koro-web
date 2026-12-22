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
  getListMyHiddenPostsUrl,
  type listMyHiddenPostsResponse,
} from '@/lib/api/generated/endpoints/feed/feed';
import { HIDDEN_POSTS_PATH } from '@/lib/routes';

export const generateMetadata = appTitle('hiddenPosts');

/**
 * Duyurular › Gizlenenler (koro-design B10 `adim=gizlenen`, WEB-111; `listMyHiddenPosts`, WEB-038, Q-35): en son
 * gizlenen önce; her kartta "Gizlemeyi geri al" (`unhidePost`; geri alınan gönderi sayfa yenilenince listeden çıkar).
 * Eski `/duyurular/gizlediklerim` 308 ile buraya.
 */
async function Page(props: ListPageProps) {
  const { cursor } = await readMineList(props);
  const [t, page] = await Promise.all([
    getTranslations('feed'),
    fetchMine<listMyHiddenPostsResponse>(getListMyHiddenPostsUrl({ cursor })),
  ]);
  return (
    <>
      {page.items.length > 0 ? (
        <PostList items={page.items} hide="undo" />
      ) : (
        <BosDurum kind="start" title={t('hiddenEmpty')} />
      )}
      <Pager path={HIDDEN_POSTS_PATH} nextCursor={page.next_cursor} />
    </>
  );
}

export default wholePage(Page);
