import 'server-only';

import { getTranslations } from 'next-intl/server';
import { notFound } from 'next/navigation';
import type { ReactNode } from 'react';

import { CardList, CardListItem } from '@/components/ui/card-list';
import { EmptyState } from '@/components/ui/empty-state';
import { fetchMine } from '@/features/me/server/fetch';
import { ORG_PAGE_SIZE, type SearchParams } from '@/features/org/list';
import type { OrgContext } from '@/features/org/server/context';
import { Pager } from '@/features/public/components/pager';
import { CURSOR_PARAM, readCursor } from '@/features/public/paths';
import { Link } from '@/i18n/navigation';
import {
  getGetDispatchUrl,
  getListDispatchesUrl,
  type getDispatchResponse,
  type listDispatchesResponse,
} from '@/lib/api/generated/endpoints/outreach/outreach';
import { isUuid } from '@/lib/ids';

import { CancelDispatch } from '../components/cancel-dispatch';
import { DispatchSummary } from '../components/dispatch-view';

/**
 * Dağıtım sayfaları (WEB-011 kulüp, WEB-052 şirket; aynı iskelet, okumalar sayfanın `guardOrgPage`'i içinde). Dağıtım
 * hedefli gönderiden planlanır (gönderi listesindeki "kitleye bildir" ya da hedefli gönderi formu). Sayılar Go'nun
 * yayımlanmış tahminleri (k ≥ 10); şirketin dağıtımı ticaridir (yalnız rızalılara, `targeted_dispatch` hakkı; iptal
 * hakkı iade eder). Kişisel veri yok: imleç URL'de.
 */

/** Dağıtımlar (`listDispatches`, en yeni önce). */
export async function renderDispatchList(
  ctx: OrgContext,
  search: SearchParams,
): Promise<ReactNode> {
  const cursor = readCursor(search[CURSOR_PARAM]);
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
            <DispatchSummary orgId={ctx.orgId} kind={ctx.kind} dispatch={dispatch} detailLink />
          </CardListItem>
        ))}
      </CardList>
      <Pager path={ctx.paths.dispatches} nextCursor={page.next_cursor} />
    </main>
  );
}

/** Dağıtım ayrıntısı (`getDispatch`) + planlanmışsa iptal (`cancelDispatch`). */
export async function renderDispatch(ctx: OrgContext, dispatchId: string): Promise<ReactNode> {
  if (!isUuid(dispatchId)) notFound();
  const [t, dispatch] = await Promise.all([
    getTranslations('outreach'),
    fetchMine<getDispatchResponse>(getGetDispatchUrl(ctx.orgId, dispatchId)),
  ]);
  return (
    <main id="main">
      <h1>{t('dispatch.title')}</h1>
      <p>
        <Link href={ctx.paths.dispatches}>{t('dispatch.backToList')}</Link>
      </p>
      <p>{t('dispatch.estimatesNote')}</p>
      <DispatchSummary orgId={ctx.orgId} kind={ctx.kind} dispatch={dispatch} />
      {dispatch.status === 'scheduled' ? (
        <CancelDispatch orgId={ctx.orgId} dispatchId={dispatch.dispatch_id} />
      ) : null}
    </main>
  );
}
