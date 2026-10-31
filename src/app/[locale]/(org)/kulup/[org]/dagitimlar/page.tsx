import { getTranslations } from 'next-intl/server';

import { CardList, CardListItem } from '@/components/ui/card-list';
import { EmptyState } from '@/components/ui/empty-state';
import { fetchMine } from '@/features/me/server/fetch';
import { ORG_PAGE_SIZE, type SearchParams } from '@/features/org/list';
import { orgTitle } from '@/features/org/metadata';
import { openOrgPage, type OrgRouteParams } from '@/features/org/server/context';
import { guardOrgPage } from '@/features/org/server/guard';
import { DispatchSummary } from '@/features/outreach/components/dispatch-view';
import { Pager } from '@/features/public/components/pager';
import { CURSOR_PARAM, readCursor } from '@/features/public/paths';
import {
  getListDispatchesUrl,
  type listDispatchesResponse,
} from '@/lib/api/generated/endpoints/outreach/outreach';

export const generateMetadata = orgTitle('dispatches');

/**
 * Kulübün dağıtımları (`listDispatches`, en yeni önce; WEB-011). Dağıtım hedefli gönderiden planlanır (gönderi
 * listesindeki "kitleye bildir" ya da hedefli gönderi formu). Kişisel veri yok: imleç URL'de.
 */
export default async function Page({
  params,
  searchParams,
}: OrgRouteParams & { searchParams: Promise<SearchParams> }) {
  const ctx = await openOrgPage(params, 'club');
  return guardOrgPage(async () => {
    const cursor = readCursor((await searchParams)[CURSOR_PARAM]);
    const [t, page] = await Promise.all([
      getTranslations('outreach'),
      fetchMine<listDispatchesResponse>(
        getListDispatchesUrl(ctx.orgId, { limit: ORG_PAGE_SIZE, cursor }),
      ),
    ]);
    return (
      <main id="main">
        <h1>{t('list.title')}</h1>
        <p>{t('list.intro')}</p>
        {page.items.length === 0 ? <EmptyState title={t('list.empty')} /> : null}
        <CardList>
          {page.items.map((dispatch) => (
            <CardListItem key={dispatch.dispatch_id}>
              <DispatchSummary orgId={ctx.orgId} kind="club" dispatch={dispatch} detailLink />
            </CardListItem>
          ))}
        </CardList>
        <Pager path={ctx.paths.dispatches} nextCursor={page.next_cursor} />
      </main>
    );
  });
}
