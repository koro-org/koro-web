import { getTranslations } from 'next-intl/server';

import { AdminPage } from '@/features/admin/components/admin-page';
import { ADMIN_PAGE_SIZE } from '@/features/admin/list';
import { adminTitle } from '@/features/admin/metadata';
import { canHint } from '@/features/admin/roles';
import { type AdminRouteParams, openAdminPage } from '@/features/admin/server/context';
import { guardAdminPage } from '@/features/admin/server/guard';
import { fetchMine } from '@/features/me/server/fetch';
import { FilterNav } from '@/features/org/components/filter-nav';
import { enumParam, type SearchParams, STATUS_PARAM } from '@/features/org/list';
import { ClubClaimList } from '@/features/university/components/club-claims';
import {
  type adminListClubClaimsResponse,
  getAdminListClubClaimsUrl,
} from '@/lib/api/generated/endpoints/directory/directory';
import { AdminListClubClaimsStatus } from '@/lib/api/generated/model';
import { ADMIN_PATHS } from '@/lib/routes';

export const generateMetadata = adminTitle('clubClaims');

const STATUSES = Object.values(AdminListClubClaimsStatus);

/**
 * Kulüp sahiplik talepleri (WEB-015; `adminListClubClaims`, E-21 / 03 k33): destek ve platform yöneticisi bütün
 * talepleri görür; karar platform yöneticisinin olduğu taleplerde (hassas kulüp, temsilcisi olmayan üniversite, 7 günü
 * geçen talep) verilir. Liste bileşeni üniversite paneliyle ortak (`ClubClaimList`). Kişisel veri: önbelleksiz.
 */
export default async function Page({
  params,
  searchParams,
}: AdminRouteParams & { searchParams: Promise<SearchParams> }) {
  const ctx = await openAdminPage(params);
  return guardAdminPage(async () => {
    const search = await searchParams;
    const status = enumParam(search, STATUS_PARAM, STATUSES);
    const [t, tClaims, first] = await Promise.all([
      getTranslations('admin.clubClaims'),
      getTranslations('university.claims'),
      fetchMine<adminListClubClaimsResponse>(
        getAdminListClubClaimsUrl({ ...(status ? { status } : {}), limit: ADMIN_PAGE_SIZE }),
      ),
    ]);
    return (
      <AdminPage title={t('title')} intro={t('intro')}>
        <FilterNav
          label={tClaims('statusFilter')}
          path={ADMIN_PATHS.clubClaims}
          name={STATUS_PARAM}
          current={status ?? 'pending'}
          options={STATUSES.map((value) => ({ value, label: tClaims(`filters.${value}`) }))}
        />
        <ClubClaimList
          key={status ?? ''}
          status={status}
          first={first}
          viewer={{ platform: true, canDecide: canHint(ctx.roles, 'claimDecide') }}
        />
      </AdminPage>
    );
  });
}
