import { getTranslations } from 'next-intl/server';

import { buttonVariants } from '@/components/ui/button';
import { AdminPage } from '@/features/admin/components/admin-page';
import { adminTitle } from '@/features/admin/metadata';
import { ADMIN_PAGE_SIZE } from '@/features/admin/list';
import { BreachList } from '@/features/admin/privacy/breaches/components/breach-list';
import { type AdminRouteParams, openAdminPage } from '@/features/admin/server/context';
import { guardAdminPage } from '@/features/admin/server/guard';
import { fetchMine } from '@/features/me/server/fetch';
import { FilterNav } from '@/features/org/components/filter-nav';
import { enumParam, type SearchParams, STATUS_PARAM } from '@/features/org/list';
import { Link } from '@/i18n/navigation';
import {
  type adminListBreachesResponse,
  getAdminListBreachesUrl,
} from '@/lib/api/generated/endpoints/kvkk/kvkk';
import { type AdminListBreachesParams, AdminListBreachesStatus } from '@/lib/api/generated/model';
import { ADMIN_PATHS } from '@/lib/routes';

export const generateMetadata = adminTitle('breaches');

const STATUSES = Object.values(AdminListBreachesStatus);

/**
 * Kişisel veri ihlalleri (WEB-018; `adminListBreaches`: DPO + pad). Kurul bildirim süresi (72 saat) ve veri sorumlusu
 * bildirimi (24 saat) Go'nun son tarihleri ve kalan saatleriyle; liste sayfalı (BE-129), ihlal ayrıntısı önbelleksiz
 * okunur, adrese yalnız durum süzgeci girer (imleç girmez).
 */
export default async function Page({
  params,
  searchParams,
}: AdminRouteParams & { searchParams: Promise<SearchParams> }) {
  const ctx = await openAdminPage(params);
  return guardAdminPage(async () => {
    const search = await searchParams;
    const status = enumParam(search, STATUS_PARAM, STATUSES);
    const query: AdminListBreachesParams = status ? { status } : {};
    const [t, list] = await Promise.all([
      getTranslations('admin.privacy.breaches'),
      fetchMine<adminListBreachesResponse>(
        getAdminListBreachesUrl({ ...query, limit: ADMIN_PAGE_SIZE }),
      ),
    ]);
    return (
      <AdminPage
        title={t('title')}
        intro={t('intro')}
        list={{ path: ADMIN_PATHS.breaches, query: { [STATUS_PARAM]: status } }}
        actions={
          <Link className={buttonVariants({ size: 'sm' })} href={ADMIN_PATHS.newBreach}>
            {t('newLink')}
          </Link>
        }
      >
        <FilterNav
          label={t('statusFilter')}
          path={ADMIN_PATHS.breaches}
          name={STATUS_PARAM}
          current={status}
          options={[
            { label: t('all') },
            ...STATUSES.map((value) => ({ value, label: t(`statuses.${value}`) })),
          ]}
        />
        <BreachList key={JSON.stringify(query)} params={query} first={list} me={ctx.userId} />
      </AdminPage>
    );
  });
}
