import { getTranslations } from 'next-intl/server';

import { AdminPage } from '@/features/admin/components/admin-page';
import { TransferEntry } from '@/features/admin/finance/transfers/components/transfer-entry';
import { TransferSearch } from '@/features/admin/finance/transfers/components/transfer-list';
import { mapPage, toCollectionAccountView, toTransferView } from '@/features/admin/finance/view';
import { ADMIN_PAGE_SIZE } from '@/features/admin/list';
import { adminTitle } from '@/features/admin/metadata';
import { canHint } from '@/features/admin/roles';
import { type AdminRouteParams, openAdminPage } from '@/features/admin/server/context';
import { guardAdminPage } from '@/features/admin/server/guard';
import { fetchMine } from '@/features/me/server/fetch';
import { FilterNav } from '@/features/org/components/filter-nav';
import { enumParam, type SearchParams, STATUS_PARAM } from '@/features/org/list';
import {
  type adminListCollectionAccountsResponse,
  type adminQueryIncomingTransfersResponse,
  getAdminListCollectionAccountsUrl,
  getAdminQueryIncomingTransfersUrl,
} from '@/lib/api/generated/endpoints/payments/payments';
import {
  type QueryTransfersInputBody,
  QueryTransfersInputBodyStatus,
} from '@/lib/api/generated/model';
import { ADMIN_PATHS } from '@/lib/routes';

export const generateMetadata = adminTitle('transfers');

const STATUSES = Object.values(QueryTransfersInputBodyStatus);

/**
 * Gelen havaleler (WEB-017; 03 §5.16 `payments.transfer.*`): durum süzgeci adreste (Go enum'u), metin/tarih araması
 * bellekte (`TransferSearch`); Go'ya ikisi de `adminQueryIncomingTransfers` POST gövdesiyle (BE-128), elle giriş ve CSV içe aktarma yalnız finans yöneticisinde (etkin tahsilat hesapları;
 * hesap etiketi + maskeli IBAN). Eşleştirme ve iade adımları havale sayfasında.
 */
export default async function Page({
  params,
  searchParams,
}: AdminRouteParams & { searchParams: Promise<SearchParams> }) {
  const ctx = await openAdminPage(params);
  return guardAdminPage(async () => {
    const status = enumParam(await searchParams, STATUS_PARAM, STATUSES);
    const query: QueryTransfersInputBody = status ? { status } : {};
    const canEnter = canHint(ctx.roles, 'transferManage');
    const [t, tStatus, list, accounts] = await Promise.all([
      getTranslations('admin.finance.transfers'),
      getTranslations('admin.finance.transfers.statuses'),
      fetchMine<adminQueryIncomingTransfersResponse>(getAdminQueryIncomingTransfersUrl(), {
        search: { ...query, limit: ADMIN_PAGE_SIZE },
      }),
      canEnter
        ? fetchMine<adminListCollectionAccountsResponse>(getAdminListCollectionAccountsUrl(), {
            missing: [403],
          })
        : null,
    ]);
    const options = (accounts?.items ?? [])
      .map(toCollectionAccountView)
      .filter((a) => a.status === 'active')
      .map((a) => ({ account_id: a.account_id, label: `${a.label} · ${a.iban_masked}` }));
    return (
      <AdminPage title={t('title')} intro={t('intro')}>
        <details key={status ?? ''}>
          <summary className="min-h-11 cursor-pointer py-2 text-sm font-semibold text-primary focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ring">
            {t('statusFilter')} · {status ? tStatus(status) : t('allStatuses')}
          </summary>
          <FilterNav
            label={t('statusFilter')}
            path={ADMIN_PATHS.finance.transfers}
            name={STATUS_PARAM}
            current={status}
            options={[
              { label: t('allStatuses') },
              ...STATUSES.map((value) => ({ value, label: tStatus(value) })),
            ]}
          />
        </details>
        <TransferSearch key={status ?? ''} status={status} first={mapPage(list, toTransferView)} />
        {canEnter ? <TransferEntry accounts={options} /> : null}
      </AdminPage>
    );
  });
}
