import { getTranslations } from 'next-intl/server';

import { companyTitle } from '@/features/company/metadata';
import { fetchMine } from '@/features/me/server/fetch';
import { FilterNav } from '@/features/org/components/filter-nav';
import { FilterNote } from '@/features/org/components/filter-note';
import {
  enumParam,
  EVENT_PARAM,
  filterQuery,
  idParam,
  ORG_PAGE_SIZE,
  type SearchParams,
  STATUS_PARAM,
} from '@/features/org/list';
import { openOrgPage, type OrgRouteParams } from '@/features/org/server/context';
import { guardOrgPage } from '@/features/org/server/guard';
import { OrderListView } from '@/features/purchases/components/order-list';
import { ORDER_STATUSES } from '@/features/purchases/params';
import {
  getListOrgOrdersUrl,
  type listOrgOrdersResponse,
} from '@/lib/api/generated/endpoints/orders/orders';

export const generateMetadata = companyTitle('orders');

/**
 * Şirketin siparişleri (WEB-013; `listOrgOrders`, alıcı görünümü), duruma göre süzgeç. Etkinlik süzgeci (BE-199,
 * WEB-086) sponsorluk sonuçlarındaki etkinlik satırından gelir (`?etkinlik=<id>`, sekmesi yok, notla kaldırılır);
 * durum sekmeleri onu korur. İmleç adreste değil, ilk sayfa süzgeçle sunucuda: başka süzgecin imleci Go'ya gitmez.
 */
export default async function Page({
  params,
  searchParams,
}: OrgRouteParams & { searchParams: Promise<SearchParams> }) {
  const ctx = await openOrgPage(params, 'company');
  return guardOrgPage(async () => {
    const search = await searchParams;
    const status = enumParam(search, STATUS_PARAM, ORDER_STATUSES);
    const eventId = idParam(search, EVENT_PARAM);
    const filter = { ...(status ? { status } : {}), ...(eventId ? { event_id: eventId } : {}) };
    const query = { [STATUS_PARAM]: status, [EVENT_PARAM]: eventId };
    const [t, tStatus, first] = await Promise.all([
      getTranslations('purchases.orders'),
      getTranslations('purchases.orderStatuses'),
      fetchMine<listOrgOrdersResponse>(
        getListOrgOrdersUrl(ctx.orgId, { ...filter, limit: ORG_PAGE_SIZE }),
      ),
    ]);
    return (
      <main id="main">
        <h1>{t('title')}</h1>
        {eventId ? (
          <FilterNote
            clearLabel={t('eventFilterClear')}
            clear={{
              pathname: ctx.paths.company.orders,
              query: filterQuery(query, EVENT_PARAM, undefined),
            }}
          >
            {t('eventFilter')}
          </FilterNote>
        ) : null}
        <FilterNav
          label={t('statusFilter')}
          path={ctx.paths.company.orders}
          name={STATUS_PARAM}
          current={status}
          query={query}
          options={[
            { label: t('allStatuses') },
            ...ORDER_STATUSES.map((value) => ({ value, label: tStatus(value) })),
          ]}
        />
        <OrderListView orgId={ctx.orgId} filter={filter} first={first} />
      </main>
    );
  });
}
