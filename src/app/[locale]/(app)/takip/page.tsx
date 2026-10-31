import { getTranslations } from 'next-intl/server';

import { CardList, CardListItem } from '@/components/ui/card-list';
import { EmptyState } from '@/components/ui/empty-state';
import { FollowsNav } from '@/features/follows/components/follows-nav';
import { OrgName } from '@/features/follows/components/org-name';
import { MeActionButton } from '@/features/me/components/me-action-button';
import { PAGE_SIZE, readMineList } from '@/features/me/list';
import { appTitle } from '@/features/me/metadata';
import { fetchMine } from '@/features/me/server/fetch';
import { Pager } from '@/features/public/components/pager';
import type { ListPageProps } from '@/features/public/list-page';
import {
  getListMyFollowsUrl,
  type listMyFollowsResponse,
} from '@/lib/api/generated/endpoints/feed/feed';
import { FOLLOWS_PATH } from '@/lib/routes';

export const generateMetadata = appTitle('follows');

/** Takip ettiğim org'lar (`listMyFollows`; org kimin takip ettiğini görmez). Üyelikle gelen takip ayrıca belirtilir. */
export default async function Page(props: ListPageProps) {
  const { cursor } = await readMineList(props);
  const [t, page] = await Promise.all([
    getTranslations('follows'),
    fetchMine<listMyFollowsResponse>(getListMyFollowsUrl({ limit: PAGE_SIZE, cursor })),
  ]);
  return (
    <main id="main">
      <h1>{t('title')}</h1>
      <FollowsNav current={FOLLOWS_PATH} />
      {page.items.length > 0 ? (
        <CardList>
          {page.items.map((f) => (
            <CardListItem key={f.org.org_id}>
              <p className="mb-0 font-semibold">
                <OrgName org={f.org} />
              </p>
              <p className="mb-0 text-sm text-muted-foreground">
                {t(`sources.${f.source}`)}
                {f.notify ? ` · ${t('notifyOn')}` : null}
              </p>
              <MeActionButton
                action={{ kind: 'unfollow', orgId: f.org.org_id }}
                label={t('actions.unfollow')}
              />
            </CardListItem>
          ))}
        </CardList>
      ) : (
        <EmptyState title={t('empty')} />
      )}
      <Pager path={FOLLOWS_PATH} nextCursor={page.next_cursor} />
    </main>
  );
}
