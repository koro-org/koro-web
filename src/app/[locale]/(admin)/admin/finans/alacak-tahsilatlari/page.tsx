import { getTranslations } from 'next-intl/server';

import { AdminPage } from '@/features/admin/components/admin-page';
import { idParam, PAYEE_PARAM } from '@/features/admin/finance/model';
import { ReceivableListView } from '@/features/admin/finance/receivables/components/receivable-list';
import { ADMIN_PAGE_SIZE } from '@/features/admin/list';
import { adminTitle } from '@/features/admin/metadata';
import { type AdminRouteParams, openAdminPage } from '@/features/admin/server/context';
import { guardAdminPage } from '@/features/admin/server/guard';
import { fetchMine } from '@/features/me/server/fetch';
import { FilterNav } from '@/features/org/components/filter-nav';
import { enumParam, type SearchParams, STATUS_PARAM } from '@/features/org/list';
import {
  type adminListReceivableCollectionsResponse,
  getAdminListReceivableCollectionsUrl,
} from '@/lib/api/generated/endpoints/payments/payments';
import {
  type AdminListReceivableCollectionsParams,
  AdminListReceivableCollectionsStatus,
} from '@/lib/api/generated/model';
import { ADMIN_PATHS } from '@/lib/routes';

export const generateMetadata = adminTitle('receivables');

const STATUSES = Object.values(AdminListReceivableCollectionsStatus);

/**
 * Alacak tahsilatları (WEB-017; 03 §5.16 `payments.receivable.*`): durum süzgeci ve alacaklı (kimlik) süzgeci adreste.
 * Talep gelen havalenin sayfasından açılır; onay dört göz + yeniden doğrulama.
 */
export default async function Page({
  params,
  searchParams,
}: AdminRouteParams & { searchParams: Promise<SearchParams> }) {
  const ctx = await openAdminPage(params);
  return guardAdminPage(async () => {
    const search = await searchParams;
    const status = enumParam(search, STATUS_PARAM, STATUSES);
    const payeeId = idParam(search, PAYEE_PARAM);
    const query: AdminListReceivableCollectionsParams = {
      ...(status ? { status } : {}),
      ...(payeeId ? { payee_id: payeeId } : {}),
    };
    const [t, tStatus, list] = await Promise.all([
      getTranslations('admin.finance.receivables'),
      getTranslations('admin.finance.receivables.statuses'),
      fetchMine<adminListReceivableCollectionsResponse>(
        getAdminListReceivableCollectionsUrl({ ...query, limit: ADMIN_PAGE_SIZE }),
      ),
    ]);
    return (
      <AdminPage title={t('title')} intro={t('intro')}>
        <FilterNav
          label={t('statusFilter')}
          path={ADMIN_PATHS.finance.receivables}
          name={STATUS_PARAM}
          current={status}
          query={{ [STATUS_PARAM]: status, [PAYEE_PARAM]: payeeId }}
          options={[
            { label: t('allStatuses') },
            ...STATUSES.map((value) => ({ value, label: tStatus(value) })),
          ]}
        />
        <ReceivableListView
          key={JSON.stringify(query)}
          params={query}
          first={list}
          me={ctx.userId}
          roles={ctx.roles}
          reauth={ctx.reauth}
        />
      </AdminPage>
    );
  });
}
