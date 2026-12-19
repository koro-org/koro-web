import { getTranslations } from 'next-intl/server';

import { buttonVariants } from '@/components/ui/button';
import { AdminPage } from '@/features/admin/components/admin-page';
import { ADMIN_PAGE_SIZE, KIND_PARAM } from '@/features/admin/list';
import { adminTitle } from '@/features/admin/metadata';
import { DsrQueue } from '@/features/admin/privacy/dsr/components/dsr-queue';
import { toQueueRow } from '@/features/admin/privacy/dsr/model';
import { canHint } from '@/features/admin/roles';
import { type AdminRouteParams, openAdminPage } from '@/features/admin/server/context';
import { guardAdminPage } from '@/features/admin/server/guard';
import { fetchMine } from '@/features/me/server/fetch';
import { FilterNav } from '@/features/org/components/filter-nav';
import { enumParam, type SearchParams, STATUS_PARAM } from '@/features/org/list';
import { Link } from '@/i18n/navigation';
import {
  type adminListDataRequestsResponse,
  getAdminListDataRequestsUrl,
} from '@/lib/api/generated/endpoints/kvkk/kvkk';
import {
  type AdminListDataRequestsParams,
  AdminListDataRequestsStatus,
  AdminListDataRequestsType,
} from '@/lib/api/generated/model';
import { ADMIN_PATHS } from '@/lib/routes';

export const generateMetadata = adminTitle('dataRequests');

const STATUSES = Object.values(AdminListDataRequestsStatus);
const TYPES = Object.values(AdminListDataRequestsType);

/**
 * Veri sahibi başvuruları kuyruğu (WEB-018; `adminListDataRequests`). Süzgeçler (durum, tür) Go enum değeri olarak
 * adreste; kişi bilgisi yok. İlk sayfa önbelleksiz okunur ve satıra indirgenir (ad/e-posta/açıklama istemciye gitmez).
 */
export default async function Page({
  params,
  searchParams,
}: AdminRouteParams & { searchParams: Promise<SearchParams> }) {
  const ctx = await openAdminPage(params);
  return guardAdminPage(async () => {
    const search = await searchParams;
    const status = enumParam(search, STATUS_PARAM, STATUSES);
    const type = enumParam(search, KIND_PARAM, TYPES);
    const query: AdminListDataRequestsParams = {
      ...(status ? { status } : {}),
      ...(type ? { type } : {}),
    };
    const [t, first] = await Promise.all([
      getTranslations('admin.privacy.dsr'),
      fetchMine<adminListDataRequestsResponse>(
        getAdminListDataRequestsUrl({ ...query, limit: ADMIN_PAGE_SIZE }),
      ),
    ]);
    const current = { [STATUS_PARAM]: status, [KIND_PARAM]: type };
    const canManage = canHint(ctx.roles, 'dsrManage');
    return (
      <AdminPage
        title={t('title')}
        intro={t('intro')}
        list={{ path: ADMIN_PATHS.dataRequests, query: current }}
        actions={
          canManage ? (
            <Link className={buttonVariants({ size: 'sm' })} href={ADMIN_PATHS.newDataRequest}>
              {t('newLink')}
            </Link>
          ) : null
        }
      >
        {canManage ? null : <p>{t('secondApprovalOnly')}</p>}
        <FilterNav
          label={t('statusFilter')}
          path={ADMIN_PATHS.dataRequests}
          name={STATUS_PARAM}
          current={status}
          query={current}
          options={[
            { label: t('all') },
            ...STATUSES.map((value) => ({ value, label: t(`statuses.${value}`) })),
          ]}
        />
        <FilterNav
          label={t('typeFilter')}
          path={ADMIN_PATHS.dataRequests}
          name={KIND_PARAM}
          current={type}
          query={current}
          options={[
            { label: t('all') },
            ...TYPES.map((value) => ({ value, label: t(`types.${value}`) })),
          ]}
        />
        <DsrQueue
          key={JSON.stringify(query)}
          params={query}
          first={{ items: first.items.map(toQueueRow), next_cursor: first.next_cursor }}
          me={ctx.userId}
        />
      </AdminPage>
    );
  });
}
