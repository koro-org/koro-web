import { getTranslations } from 'next-intl/server';

import { buttonVariants } from '@/components/ui/button';
import { AdminPage } from '@/features/admin/components/admin-page';
import { PayoutListView } from '@/features/admin/finance/payouts/components/payout-list';
import { mapPage, toPayoutAdminView } from '@/features/admin/finance/view';
import { ADMIN_PAGE_SIZE } from '@/features/admin/list';
import { adminTitle } from '@/features/admin/metadata';
import { canHint } from '@/features/admin/roles';
import { type AdminRouteParams, openAdminPage } from '@/features/admin/server/context';
import { guardAdminPage } from '@/features/admin/server/guard';
import { fetchMine } from '@/features/me/server/fetch';
import { FilterNav } from '@/features/org/components/filter-nav';
import { enumParam, type SearchParams, STATUS_PARAM } from '@/features/org/list';
import { Link } from '@/i18n/navigation';
import {
  type adminListPayoutsResponse,
  getAdminListPayoutsUrl,
} from '@/lib/api/generated/endpoints/ledger/ledger';
import { type AdminListPayoutsParams, AdminListPayoutsStatus } from '@/lib/api/generated/model';
import { ADMIN_PATHS } from '@/lib/routes';

export const generateMetadata = adminTitle('payouts');

const STATUSES = Object.values(AdminListPayoutsStatus);

/**
 * Hakediş ödemeleri (WEB-017; 03 §5.17 `ledger.payout.list` pad + fin): durum süzgeci (ör. onay kuyruğu
 * `pending_approval`). Dondurulan IBAN sunucuda düşer, satır yalnız Go'nun maskeli değerini taşır. Yeni hakediş
 * ödenebilir kalemlerden hazırlanır (yalnız fin).
 */
export default async function Page({
  params,
  searchParams,
}: AdminRouteParams & { searchParams: Promise<SearchParams> }) {
  const ctx = await openAdminPage(params);
  return guardAdminPage(async () => {
    const search = await searchParams;
    const status = enumParam(search, STATUS_PARAM, STATUSES);
    const query: AdminListPayoutsParams = status ? { status } : {};
    const [t, tStatus, list] = await Promise.all([
      getTranslations('admin.finance.payouts'),
      getTranslations('payouts.statuses'),
      fetchMine<adminListPayoutsResponse>(
        getAdminListPayoutsUrl({ ...query, limit: ADMIN_PAGE_SIZE }),
      ),
    ]);
    return (
      <AdminPage
        title={t('title')}
        intro={t('intro')}
        actions={
          canHint(ctx.roles, 'payoutManage') ? (
            <Link className={buttonVariants({ size: 'sm' })} href={ADMIN_PATHS.finance.payables}>
              {t('payablesLink')}
            </Link>
          ) : null
        }
      >
        <FilterNav
          label={t('statusFilter')}
          path={ADMIN_PATHS.finance.payouts}
          name={STATUS_PARAM}
          current={status}
          options={[
            { label: t('allStatuses') },
            ...STATUSES.map((value) => ({ value, label: tStatus(value) })),
          ]}
        />
        <PayoutListView
          key={status ?? ''}
          params={query}
          first={mapPage(list, toPayoutAdminView)}
          me={ctx.userId}
        />
      </AdminPage>
    );
  });
}
