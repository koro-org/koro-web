import { getTranslations } from 'next-intl/server';

import { EmptyState } from '@/components/ui/empty-state';
import { FeedNav, FOLLOWING_FEED_HREF } from '@/features/feed/components/feed-nav';
import { kindHref, KindNav } from '@/features/feed/components/kind-nav';
import { PostList } from '@/features/feed/components/post-list';
import { KIND_PARAM, kindQuery, kindsOf, readKindFilter } from '@/features/feed/kinds';
import { FOLLOWING_PARAM, readMineList } from '@/features/me/list';
import { appTitle } from '@/features/me/metadata';
import { fetchMine } from '@/features/me/server/fetch';
import { Pager } from '@/features/public/components/pager';
import type { ListPageProps } from '@/features/public/list-page';
import { redirect } from '@/i18n/navigation';
import { type getFeedResponse, getGetFeedUrl } from '@/lib/api/generated/endpoints/feed/feed';
import { FEED_PATH } from '@/lib/routes';

export const generateMetadata = appTitle('feed');

/** Başka süzgecin (ya da bayatlamış) imleci: Go 422 `page.invalid_cursor` → süzgecin ilk sayfası. */
const INVALID_CURSOR = 'page.invalid_cursor';

/**
 * Duyurular (`getFeed`): keşfet (görebildiğim her gönderi) ya da `?takip=1` (takip ettiğim/üyesi olduğum org'lar);
 * `?tur=` gönderi türü sekmesi (WEB-084, BE-191: Go'ya kanonik tür kümesi). Kişisel okuma, önbellek yok; `(app)`
 * noindex. İmleç sekme + tür kümesine bağlı: sekme bağlantıları imleci düşürür, başka süzgecin imleci ilk sayfaya döner.
 */
export default async function Page(props: ListPageProps) {
  const { locale, cursor, flag } = await readMineList(props);
  const following = flag(FOLLOWING_PARAM);
  const kind = readKindFilter((await props.searchParams)[KIND_PARAM]);
  const tabQuery: Record<string, string> = following ? { [FOLLOWING_PARAM]: '1' } : {};
  const [t, page] = await Promise.all([
    getTranslations('feed'),
    fetchMine<getFeedResponse>(
      getGetFeedUrl({ cursor, tab: following ? 'following' : 'discover', kind: kindsOf(kind) }),
      { missing: cursor ? [INVALID_CURSOR] : [] },
    ),
  ]);
  if (!page) return redirect({ href: kindHref(FEED_PATH, kind, tabQuery), locale });
  return (
    <main id="main">
      <h1>{t('title')}</h1>
      <FeedNav current={following ? FOLLOWING_FEED_HREF : FEED_PATH} />
      <KindNav path={FEED_PATH} current={kind} query={tabQuery} />
      {page.items.length > 0 ? (
        <PostList items={page.items} hide="refresh" />
      ) : (
        <EmptyState title={t(kind ? 'emptyKind' : following ? 'emptyFollowing' : 'empty')} />
      )}
      <Pager
        path={FEED_PATH}
        nextCursor={page.next_cursor}
        query={{ ...tabQuery, ...kindQuery(kind) }}
      />
    </main>
  );
}
