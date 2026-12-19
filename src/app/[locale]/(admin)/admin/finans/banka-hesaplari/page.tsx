import { getTranslations } from 'next-intl/server';

import { AdminPage } from '@/features/admin/components/admin-page';
import { BankAccountQueue } from '@/features/admin/finance/bank-accounts/components/bank-account-queue';
import { mapPage, toBankAccountAdminRow } from '@/features/admin/finance/view';
import { ADMIN_PAGE_SIZE } from '@/features/admin/list';
import { adminTitle } from '@/features/admin/metadata';
import { type AdminRouteParams, openAdminPage } from '@/features/admin/server/context';
import { guardAdminPage } from '@/features/admin/server/guard';
import { fetchMine } from '@/features/me/server/fetch';
import { FilterNav } from '@/features/org/components/filter-nav';
import { enumParam, type SearchParams, STATUS_PARAM } from '@/features/org/list';
import {
  type adminListBankAccountsResponse,
  getAdminListBankAccountsUrl,
} from '@/lib/api/generated/endpoints/parties/parties';
import {
  type AdminListBankAccountsParams,
  AdminListBankAccountsStatus,
} from '@/lib/api/generated/model';
import { ADMIN_PATHS } from '@/lib/routes';

export const generateMetadata = adminTitle('bankAccounts');

const STATUSES = Object.values(AdminListBankAccountsStatus);

/**
 * Alacaklı banka hesapları (WEB-017; `adminListBankAccounts`, eskiden yeniye): süzgeçsiz iki bekleyen durum (dört göz
 * kuyruğu), durum süzgeci adreste. IBAN yalnız Go'nun maskeli değeri (`toBankAccountAdminRow`; BE-129); kanıt belgesi yalnız tıklanınca.
 */
export default async function Page({
  params,
  searchParams,
}: AdminRouteParams & { searchParams: Promise<SearchParams> }) {
  const ctx = await openAdminPage(params);
  return guardAdminPage(async () => {
    const status = enumParam(await searchParams, STATUS_PARAM, STATUSES);
    const query: AdminListBankAccountsParams = status ? { status } : {};
    const [t, tStatus, list] = await Promise.all([
      getTranslations('admin.finance.bankAccounts'),
      getTranslations('payees.accounts.statuses'),
      fetchMine<adminListBankAccountsResponse>(
        getAdminListBankAccountsUrl({ ...query, limit: ADMIN_PAGE_SIZE }),
      ),
    ]);
    return (
      <AdminPage title={t('title')} intro={t('intro')}>
        <FilterNav
          label={t('statusFilter')}
          path={ADMIN_PATHS.finance.bankAccounts}
          name={STATUS_PARAM}
          current={status}
          options={[
            { label: t('pendingOnly') },
            ...STATUSES.map((value) => ({ value, label: tStatus(value) })),
          ]}
        />
        <BankAccountQueue
          key={status ?? ''}
          params={query}
          first={mapPage(list, toBankAccountAdminRow)}
          me={ctx.userId}
          roles={ctx.roles}
          reauth={ctx.reauth}
        />
      </AdminPage>
    );
  });
}
