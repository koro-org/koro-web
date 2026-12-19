import { getTranslations } from 'next-intl/server';

import { SectionCard } from '@/components/ui/card';
import { AdminPage } from '@/features/admin/components/admin-page';
import { idParam, ORDER_PARAM, PAYMENT_PARAM } from '@/features/admin/finance/model';
import { RefundListView } from '@/features/admin/finance/refunds/components/refund-list';
import { RefundsDue } from '@/features/admin/finance/refunds/components/refunds-due';
import { mapPage, toRefundView } from '@/features/admin/finance/view';
import { ADMIN_PAGE_SIZE } from '@/features/admin/list';
import { adminTitle } from '@/features/admin/metadata';
import { canHint } from '@/features/admin/roles';
import { type AdminRouteParams, openAdminPage } from '@/features/admin/server/context';
import { guardAdminPage } from '@/features/admin/server/guard';
import { fetchMine } from '@/features/me/server/fetch';
import { FilterNav } from '@/features/org/components/filter-nav';
import { enumParam, type SearchParams, STATUS_PARAM } from '@/features/org/list';
import {
  type adminListRefundsDueResponse,
  type adminListRefundsResponse,
  getAdminListRefundsDueUrl,
  getAdminListRefundsUrl,
} from '@/lib/api/generated/endpoints/payments/payments';
import { type AdminListRefundsParams, AdminListRefundsStatus } from '@/lib/api/generated/model';
import { ADMIN_PATHS } from '@/lib/routes';

export const generateMetadata = adminTitle('refunds');

const STATUSES = Object.values(AdminListRefundsStatus);

/**
 * İadeler (WEB-017; 03 §5.16 `payments.refund.*`, §6.1 dört göz): iade bekleyen para kuyruğu (`adminListRefundsDue`;
 * satırdan talep açılır) ve iade listesi (`adminListRefunds`; durum süzgeci adreste, sipariş/ödeme süzgeci yalnız
 * kimlik). Hedef IBAN'lar yalnız Go'nun maskeli değeri (`toRefundView`; BE-129).
 */
export default async function Page({
  params,
  searchParams,
}: AdminRouteParams & { searchParams: Promise<SearchParams> }) {
  const ctx = await openAdminPage(params);
  return guardAdminPage(async () => {
    const search = await searchParams;
    const status = enumParam(search, STATUS_PARAM, STATUSES);
    const orderId = idParam(search, ORDER_PARAM);
    const paymentId = idParam(search, PAYMENT_PARAM);
    const query: AdminListRefundsParams = {
      ...(status ? { status } : {}),
      ...(orderId ? { order_id: orderId } : {}),
      ...(paymentId ? { payment_id: paymentId } : {}),
    };
    const [t, tStatus, list, due] = await Promise.all([
      getTranslations('admin.finance.refunds'),
      getTranslations('admin.finance.refunds.statuses'),
      fetchMine<adminListRefundsResponse>(
        getAdminListRefundsUrl({ ...query, limit: ADMIN_PAGE_SIZE }),
      ),
      fetchMine<adminListRefundsDueResponse>(getAdminListRefundsDueUrl({ limit: ADMIN_PAGE_SIZE })),
    ]);
    const current = {
      [STATUS_PARAM]: status,
      [ORDER_PARAM]: orderId,
      [PAYMENT_PARAM]: paymentId,
    };
    return (
      <AdminPage title={t('title')} intro={t('intro')}>
        <SectionCard aria-labelledby="refunds-list-title">
          <h2 id="refunds-list-title">{t('listTitle')}</h2>
          {orderId || paymentId ? <p>{t('filtered')}</p> : null}
          <FilterNav
            label={t('statusFilter')}
            path={ADMIN_PATHS.finance.refunds}
            name={STATUS_PARAM}
            current={status}
            query={current}
            options={[
              { label: t('allStatuses') },
              ...STATUSES.map((value) => ({ value, label: tStatus(value) })),
            ]}
          />
          <RefundListView
            key={JSON.stringify(query)}
            params={query}
            first={mapPage(list, toRefundView)}
            me={ctx.userId}
            roles={ctx.roles}
            reauth={ctx.reauth}
          />
        </SectionCard>
        <SectionCard aria-labelledby="refunds-due-title">
          <h2 id="refunds-due-title">{t('due.title')}</h2>
          {due.items.length ? <p>{t('due.intro')}</p> : null}
          <RefundsDue items={due.items} canCreate={canHint(ctx.roles, 'refundCreate')} />
        </SectionCard>
      </AdminPage>
    );
  });
}
