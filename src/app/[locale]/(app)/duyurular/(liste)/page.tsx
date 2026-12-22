import { getTranslations } from 'next-intl/server';

import { BosDurum } from '@/components/koro/bos-durum';
import { wholePage } from '@/components/shell/whole-page';
import { buttonVariants } from '@/components/ui/button';
import { kindHref, KindNav } from '@/features/feed/components/kind-nav';
import { OpportunityStrip } from '@/features/feed/components/opportunity-strip';
import { PostList } from '@/features/feed/components/post-list';
import { KIND_PARAM, kindQuery, kindsOf, readKindFilter } from '@/features/feed/kinds';
import { readMineList } from '@/features/me/list';
import { appTitle } from '@/features/me/metadata';
import { fetchMine } from '@/features/me/server/fetch';
import { Pager } from '@/features/public/components/pager';
import type { ListPageProps } from '@/features/public/list-page';
import { CLUBS_PATH } from '@/features/public/paths';
import { Link, redirect } from '@/i18n/navigation';
import { type getFeedResponse, getGetFeedUrl } from '@/lib/api/generated/endpoints/feed/feed';
import { FEED_PATH } from '@/lib/routes';

export const generateMetadata = appTitle('feed');

/** Başka süzgecin (ya da bayatlamış) imleci: Go 422 `page.invalid_cursor` → süzgecin ilk sayfası. */
const INVALID_CURSOR = 'page.invalid_cursor';

/**
 * Duyurular › Akış (koro-design B10, WEB-111; `getFeed` `tab=following`): takip ettiğin ve üyesi olduğun kuruluşların
 * gönderileri, staj ve iş fırsatları. Üstte "Senin için fırsatlar" şeridi (öneri; ilk sayfada, süzgeçsizken), tür
 * çipleri `?tur=` (WEB-084, Go'ya kanonik tür kümesi). Kişisel okuma, önbellek yok. İmleç tür kümesine bağlı: çip
 * imleci düşürür, başka süzgecin imleci ilk sayfaya döner. Eski "Keşfet" sekmesi yok (prototipte yok; ticket notu).
 */
async function Page(props: ListPageProps) {
  const { locale, cursor } = await readMineList(props);
  const kind = readKindFilter((await props.searchParams)[KIND_PARAM]);
  const [t, page] = await Promise.all([
    getTranslations('feed'),
    fetchMine<getFeedResponse>(getGetFeedUrl({ cursor, tab: 'following', kind: kindsOf(kind) }), {
      missing: cursor ? [INVALID_CURSOR] : [],
    }),
  ]);
  if (!page) return redirect({ href: kindHref(FEED_PATH, kind), locale });
  const empty = page.items.length === 0;
  return (
    <>
      {!cursor && !kind ? <OpportunityStrip /> : null}
      {empty && !kind && !cursor ? (
        <BosDurum
          kind="start"
          title={t('emptyFollowing')}
          action={
            <Link href={CLUBS_PATH} className={buttonVariants({ size: 'sm' })}>
              {t('discoverClubs')}
            </Link>
          }
        />
      ) : (
        <>
          <KindNav path={FEED_PATH} current={kind} />
          {empty ? (
            <BosDurum
              kind="no-results"
              title={t('emptyKind')}
              action={
                <Link href={FEED_PATH} className={buttonVariants({ size: 'sm' })}>
                  {t('clearFilters')}
                </Link>
              }
            />
          ) : (
            <PostList items={page.items} hide="refresh" />
          )}
        </>
      )}
      <Pager path={FEED_PATH} nextCursor={page.next_cursor} query={kindQuery(kind)} />
    </>
  );
}

export default wholePage(Page);
