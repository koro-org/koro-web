import { getTranslations } from 'next-intl/server';

import { PanelBaslik } from '@/components/koro/panel/panel-p2';
import { MemberListView } from '@/features/members/components/member-list';
import { fetchMine } from '@/features/me/server/fetch';
import { FilterNav } from '@/features/org/components/filter-nav';
import { KurumListeSayfasi } from '@/features/org/components/kurum-listesi';
import { enumParam, ROLE_PARAM, type SearchParams, STATUS_PARAM } from '@/features/org/list';
import { orgTitle } from '@/features/org/metadata';
import { ASSIGNABLE_ROLES } from '@/features/org/roles';
import { openOrgPage, type OrgRouteParams } from '@/features/org/server/context';
import { guardOrgPage } from '@/features/org/server/guard';
import {
  getListOrgMembersUrl,
  type listOrgMembersResponse,
} from '@/lib/api/generated/endpoints/orgs/orgs';
import { ListOrgMembersStatus } from '@/lib/api/generated/model';

export const generateMetadata = orgTitle('members');

/**
 * Kulüpte sayfa 100 üye (Go'nun üst sınırı; WEB-177 `kulup-uyeler`): ada göre arama yüklenmiş satırlarda yapılır,
 * çoğu kulüp tek sayfaya sığar. Satırlar tek satırlık özet olduğu için uzun liste ekranı eskisi kadar uzatmaz.
 */
const PAGE_SIZE = 100;

const STATUSES = Object.values(ListOrgMembersStatus);

/**
 * Üyeler ve katılma talepleri (`listOrgMembers`; WEB-010). Süzgeçler Go'nun durum/rol değerleri (kişisel veri değil);
 * devam sayfaları istemcide. Hassas kulübün listesi yalnız kulüp yöneticisine; her okuma Go'da denetlenir.
 */
export default async function Page({
  params,
  searchParams,
}: OrgRouteParams & { searchParams: Promise<SearchParams> }) {
  const ctx = await openOrgPage(params, 'club');
  return guardOrgPage(async () => {
    const search = await searchParams;
    const roles = ASSIGNABLE_ROLES.club;
    const status = enumParam(search, STATUS_PARAM, STATUSES);
    const role = enumParam(search, ROLE_PARAM, roles);
    const filter = { ...(status ? { status } : {}), ...(role ? { role } : {}) };
    const [t, tRoles, first] = await Promise.all([
      getTranslations('members'),
      getTranslations('org.roles'),
      fetchMine<listOrgMembersResponse>(
        getListOrgMembersUrl(ctx.orgId, { ...filter, limit: PAGE_SIZE }),
      ),
    ]);
    const query = { [STATUS_PARAM]: status, [ROLE_PARAM]: role };
    return (
      <KurumListeSayfasi>
        <PanelBaslik>{t('title')}</PanelBaslik>
        <FilterNav
          label={t('statusFilter')}
          path={ctx.paths.members}
          name={STATUS_PARAM}
          current={status}
          query={query}
          options={[
            { label: t('allStatuses') },
            ...STATUSES.map((value) => ({ value, label: t(`filters.${value}`) })),
          ]}
        />
        <FilterNav
          chips
          label={t('roleFilter')}
          path={ctx.paths.members}
          name={ROLE_PARAM}
          current={role}
          query={query}
          options={[
            { label: t('allRoles') },
            ...roles.map((value) => ({ value, label: tRoles(value) })),
          ]}
        />
        <MemberListView
          orgId={ctx.orgId}
          kind="club"
          actor={{ role: ctx.role, platformAdmin: ctx.platformAdmin }}
          filter={filter}
          first={first}
          pageSize={PAGE_SIZE}
        />
      </KurumListeSayfasi>
    );
  });
}
