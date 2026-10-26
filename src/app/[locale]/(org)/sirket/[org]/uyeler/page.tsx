import { getTranslations } from 'next-intl/server';

import { fetchMine } from '@/features/me/server/fetch';
import { MemberListView } from '@/features/members/components/member-list';
import { FilterNav } from '@/features/org/components/filter-nav';
import {
  enumParam,
  ORG_PAGE_SIZE,
  ROLE_PARAM,
  type SearchParams,
  STATUS_PARAM,
} from '@/features/org/list';
import { ASSIGNABLE_ROLES } from '@/features/org/roles';
import { orgTitle } from '@/features/org/metadata';
import { openOrgPage, type OrgRouteParams } from '@/features/org/server/context';
import { guardOrgPage } from '@/features/org/server/guard';
import {
  getListOrgMembersUrl,
  type listOrgMembersResponse,
} from '@/lib/api/generated/endpoints/orgs/orgs';
import { ListOrgMembersStatus } from '@/lib/api/generated/model';

export const generateMetadata = orgTitle('members');

const STATUSES = Object.values(ListOrgMembersStatus);

/**
 * Şirket üyeleri (WEB-013; WEB-010 `MemberListView`, `kind="company"`): rol değişikliği yönetici/işe alım arasında,
 * çıkarma; sahip bu listeden değişmez (sahiplik devri profil sayfasında). Süzgeçler Go'nun durum/rol değerleri.
 */
export default async function Page({
  params,
  searchParams,
}: OrgRouteParams & { searchParams: Promise<SearchParams> }) {
  const ctx = await openOrgPage(params, 'company');
  return guardOrgPage(async () => {
    const search = await searchParams;
    const roles = ASSIGNABLE_ROLES.company;
    const status = enumParam(search, STATUS_PARAM, STATUSES);
    const role = enumParam(search, ROLE_PARAM, roles);
    const filter = { ...(status ? { status } : {}), ...(role ? { role } : {}) };
    const [t, tRoles, first] = await Promise.all([
      getTranslations('members'),
      getTranslations('org.roles'),
      fetchMine<listOrgMembersResponse>(
        getListOrgMembersUrl(ctx.orgId, { ...filter, limit: ORG_PAGE_SIZE }),
      ),
    ]);
    const query = { [STATUS_PARAM]: status, [ROLE_PARAM]: role };
    return (
      <main id="main">
        <h1>{t('title')}</h1>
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
          kind="company"
          actor={{ role: ctx.role, platformAdmin: ctx.platformAdmin }}
          filter={filter}
          first={first}
        />
      </main>
    );
  });
}
