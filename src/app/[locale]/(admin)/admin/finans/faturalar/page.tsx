import { getTranslations } from 'next-intl/server';

import { AdminPage } from '@/features/admin/components/admin-page';
import { InvoiceQueue } from '@/features/admin/finance/invoices/components/invoice-queue';
import { idParam, ORDER_PARAM, PAYOUT_PARAM } from '@/features/admin/finance/model';
import { ADMIN_PAGE_SIZE, KIND_PARAM } from '@/features/admin/list';
import { adminTitle } from '@/features/admin/metadata';
import { type AdminRouteParams, openAdminPage } from '@/features/admin/server/context';
import { guardAdminPage } from '@/features/admin/server/guard';
import { fetchMine } from '@/features/me/server/fetch';
import { FilterNav } from '@/features/org/components/filter-nav';
import { enumParam, type SearchParams, STATUS_PARAM } from '@/features/org/list';
import {
  type adminListInvoicesResponse,
  getAdminListInvoicesUrl,
} from '@/lib/api/generated/endpoints/billing/billing';
import {
  AdminListInvoicesKind,
  type AdminListInvoicesParams,
  AdminListInvoicesStatus,
} from '@/lib/api/generated/model';
import { ADMIN_PATHS } from '@/lib/routes';

export const generateMetadata = adminTitle('invoices');

const STATUSES = Object.values(AdminListInvoicesStatus);
const KINDS = Object.values(AdminListInvoicesKind);

/**
 * Faturalar (WEB-017; `adminListInvoices`): durum ve tür süzgeci adreste (ör. doğrulama kuyruğu `planned`, eşleşmeyen
 * `mismatch`); sipariş/hakediş süzgeci yalnız kimlik (o sayfalardan gelinir).
 */
export default async function Page({
  params,
  searchParams,
}: AdminRouteParams & { searchParams: Promise<SearchParams> }) {
  const ctx = await openAdminPage(params);
  return guardAdminPage(async () => {
    const search = await searchParams;
    const status = enumParam(search, STATUS_PARAM, STATUSES);
    const kind = enumParam(search, KIND_PARAM, KINDS);
    const orderId = idParam(search, ORDER_PARAM);
    const payoutId = idParam(search, PAYOUT_PARAM);
    const query: AdminListInvoicesParams = {
      ...(status ? { status } : {}),
      ...(kind ? { kind } : {}),
      ...(orderId ? { order_id: orderId } : {}),
      ...(payoutId ? { payout_id: payoutId } : {}),
    };
    const [t, tInv, list] = await Promise.all([
      getTranslations('admin.finance.invoices'),
      getTranslations('invoices'),
      fetchMine<adminListInvoicesResponse>(
        getAdminListInvoicesUrl({ ...query, limit: ADMIN_PAGE_SIZE }),
      ),
    ]);
    const current = {
      [STATUS_PARAM]: status,
      [KIND_PARAM]: kind,
      [ORDER_PARAM]: orderId,
      [PAYOUT_PARAM]: payoutId,
    };
    return (
      <AdminPage title={t('title')} intro={t('intro')}>
        {orderId || payoutId ? <p>{t('filtered')}</p> : null}
        <FilterNav
          label={t('statusFilter')}
          path={ADMIN_PATHS.finance.invoices}
          name={STATUS_PARAM}
          current={status}
          query={current}
          options={[
            { label: t('allStatuses') },
            ...STATUSES.map((value) => ({ value, label: tInv(`statuses.${value}`) })),
          ]}
        />
        <FilterNav
          chips
          label={t('kindFilter')}
          path={ADMIN_PATHS.finance.invoices}
          name={KIND_PARAM}
          current={kind}
          query={current}
          options={[
            { label: t('allKinds') },
            ...KINDS.map((value) => ({ value, label: tInv(`kinds.${value}`) })),
          ]}
        />
        <InvoiceQueue
          key={JSON.stringify(query)}
          params={query}
          first={list}
          me={ctx.userId}
          roles={ctx.roles}
        />
      </AdminPage>
    );
  });
}
