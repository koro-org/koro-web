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
  getListMyMutesUrl,
  type listMyMutesResponse,
} from '@/lib/api/generated/endpoints/feed/feed';
import { MUTES_PATH } from '@/lib/routes';

export const generateMetadata = appTitle('mutes');

/** Sessize aldığım org'lar (`listMyMutes`): gönderileri akışımda görünmez, sayfaları okunabilir kalır. */
export default async function Page(props: ListPageProps) {
  const { cursor } = await readMineList(props);
  const [t, page] = await Promise.all([
    getTranslations('follows'),
    fetchMine<listMyMutesResponse>(getListMyMutesUrl({ limit: PAGE_SIZE, cursor })),
  ]);
  return (
    <main id="main">
      <h1>{t('mutesTitle')}</h1>
      <FollowsNav current={MUTES_PATH} />
      <p className="text-muted-foreground">{t('mutesIntro')}</p>
      {page.items.length > 0 ? (
        <CardList>
          {page.items.map((org) => (
            <CardListItem key={org.org_id}>
              <p className="mb-0 font-semibold">
                <OrgName org={org} />
              </p>
              <MeActionButton
                action={{ kind: 'unmute', orgId: org.org_id }}
                label={t('actions.unmute')}
              />
            </CardListItem>
          ))}
        </CardList>
      ) : (
        <EmptyState title={t('mutesEmpty')} />
      )}
      <Pager path={MUTES_PATH} nextCursor={page.next_cursor} />
    </main>
  );
}
