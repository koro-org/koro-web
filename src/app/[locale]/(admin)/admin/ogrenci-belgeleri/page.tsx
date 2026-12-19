import { getLocale, getTranslations } from 'next-intl/server';

import { AdminPage } from '@/features/admin/components/admin-page';
import { EduVerificationList } from '@/features/admin/edu/components/edu-verifications';
import { ADMIN_PAGE_SIZE } from '@/features/admin/list';
import { adminTitle } from '@/features/admin/metadata';
import { canHint } from '@/features/admin/roles';
import { type AdminRouteParams, openAdminPage } from '@/features/admin/server/context';
import { guardAdminPage } from '@/features/admin/server/guard';
import { fetchMine } from '@/features/me/server/fetch';
import { FilterNav } from '@/features/org/components/filter-nav';
import { enumParam, type SearchParams, STATUS_PARAM } from '@/features/org/list';
import { loadUniversityCatalog } from '@/features/profile/catalog';
import type { Locale } from '@/i18n/routing';
import {
  type adminListEduVerificationsResponse,
  getAdminListEduVerificationsUrl,
} from '@/lib/api/generated/endpoints/identity/identity';
import { AdminListEduVerificationsStatus } from '@/lib/api/generated/model';
import { ADMIN_PATHS } from '@/lib/routes';

export const generateMetadata = adminTitle('eduVerifications');

const STATUSES = Object.values(AdminListEduVerificationsStatus);

/**
 * Öğrenci belgeleri (WEB-015; `adminListEduVerifications`). Varsayılan bekleyenler (en eskisi önce; Go). Kişisel veri:
 * önbelleksiz; üniversite seçenekleri public dizinden.
 */
export default async function Page({
  params,
  searchParams,
}: AdminRouteParams & { searchParams: Promise<SearchParams> }) {
  const ctx = await openAdminPage(params);
  return guardAdminPage(async () => {
    const search = await searchParams;
    const status = enumParam(search, STATUS_PARAM, STATUSES);
    const locale = (await getLocale()) as Locale;
    const [t, tStatus, first, universities] = await Promise.all([
      getTranslations('admin.edu'),
      getTranslations('admin.edu.statuses'),
      fetchMine<adminListEduVerificationsResponse>(
        getAdminListEduVerificationsUrl({ ...(status ? { status } : {}), limit: ADMIN_PAGE_SIZE }),
      ),
      loadUniversityCatalog(locale),
    ]);
    return (
      <AdminPage title={t('title')} intro={t('intro')}>
        <FilterNav
          label={t('statusFilter')}
          path={ADMIN_PATHS.eduVerifications}
          name={STATUS_PARAM}
          current={status ?? 'pending'}
          options={STATUSES.map((value) => ({ value, label: tStatus(value) }))}
        />
        <EduVerificationList
          key={status ?? ''}
          status={status}
          first={first}
          universities={universities.map((u) => ({ value: u.universityId, label: u.name }))}
          canReview={canHint(ctx.roles, 'eduReview')}
        />
      </AdminPage>
    );
  });
}
