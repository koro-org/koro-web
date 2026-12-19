import { getTranslations } from 'next-intl/server';

import { Ikincil, PanelBaslik } from '@/components/koro/panel/panel-p2';
import { fetchMine } from '@/features/me/server/fetch';
import { FilterNav } from '@/features/org/components/filter-nav';
import { KurumListeSayfasi } from '@/features/org/components/kurum-listesi';
import { enumParam, ORG_PAGE_SIZE, type SearchParams, STATUS_PARAM } from '@/features/org/list';
import { orgTitle } from '@/features/org/metadata';
import { openOrgPage, type OrgRouteParams } from '@/features/org/server/context';
import { guardOrgPage } from '@/features/org/server/guard';
import { ClubClaimList } from '@/features/university/components/club-claims';
import { universityPanelPaths } from '@/lib/routes';
import {
  getAdminListClubClaimsUrl,
  type adminListClubClaimsResponse,
} from '@/lib/api/generated/endpoints/directory/directory';
import { AdminListClubClaimsStatus } from '@/lib/api/generated/model';

export const generateMetadata = orgTitle('clubClaims');

const STATUSES = Object.values(AdminListClubClaimsStatus);

/**
 * Kulüp sahiplik talepleri (WEB-014; `adminListClubClaims`, E-21): yalnız bu panelin üniversitesinin kulüpleri
 * (`university_org_id`, BE-127; temsilci başka üniversiteyi isterse Go 404). Next süzmez. Varsayılan bekleyenler (Go).
 * Kişisel veri: önbelleksiz; her okuma Go'da denetlenir.
 */
export default async function Page({
  params,
  searchParams,
}: OrgRouteParams & { searchParams: Promise<SearchParams> }) {
  const ctx = await openOrgPage(params, 'university');
  return guardOrgPage(async () => {
    const search = await searchParams;
    const status = enumParam(search, STATUS_PARAM, STATUSES);
    const [t, first] = await Promise.all([
      getTranslations('university.claims'),
      fetchMine<adminListClubClaimsResponse>(
        getAdminListClubClaimsUrl({
          ...(status ? { status } : {}),
          university_org_id: ctx.orgId,
          limit: ORG_PAGE_SIZE,
        }),
      ),
    ]);
    const path = universityPanelPaths(ctx.paths.home).clubClaims;
    return (
      <KurumListeSayfasi>
        <PanelBaslik>{t('title')}</PanelBaslik>
        <Ikincil>{t('intro')}</Ikincil>
        <FilterNav
          label={t('statusFilter')}
          path={path}
          name={STATUS_PARAM}
          current={status ?? 'pending'}
          options={STATUSES.map((value) => ({ value, label: t(`filters.${value}`) }))}
        />
        <ClubClaimList status={status} universityOrgId={ctx.orgId} first={first} />
      </KurumListeSayfasi>
    );
  });
}
