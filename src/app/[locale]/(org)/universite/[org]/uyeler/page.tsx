import { getTranslations } from 'next-intl/server';

import { Ikincil, PanelBaslik } from '@/components/koro/panel/panel-p2';
import { LinkRow } from '@/components/ui/link-row';
import { MemberListView } from '@/features/members/components/member-list';
import { fetchMine } from '@/features/me/server/fetch';
import { FilterNav } from '@/features/org/components/filter-nav';
import { KurumListeSayfasi } from '@/features/org/components/kurum-listesi';
import {
  enumParam,
  ORG_PAGE_SIZE,
  ROLE_PARAM,
  type SearchParams,
  STATUS_PARAM,
} from '@/features/org/list';
import { orgTitle } from '@/features/org/metadata';
import { ASSIGNABLE_ROLES, universityPlatformHint } from '@/features/org/roles';
import { openOrgPage, type OrgRouteParams } from '@/features/org/server/context';
import { guardOrgPage } from '@/features/org/server/guard';
import {
  getListOrgMembersUrl,
  type listOrgMembersResponse,
} from '@/lib/api/generated/endpoints/orgs/orgs';
import { ListOrgMembersStatus } from '@/lib/api/generated/model';
import { serverEnv } from '@/lib/env';

export const generateMetadata = orgTitle('universityMembers');

const STATUSES = Object.values(ListOrgMembersStatus);

/**
 * Üniversite üyeleri (WEB-014; WEB-010 `MemberListView`): temsilci listeler ve çıkarır (03 §5.2 S·k-cs); rol
 * değişikliği ve davet yalnız platform yöneticisinde (k5), Go temsilciye 403 döner. Temsilciye yeni görevli talebi için
 * Koro ekibinin iletişim bağlantısı (`KORO_UNIVERSITY_CONTACT`; ayarsızsa bağlantı yok, WEB-182). Kişisel veri:
 * önbelleksiz.
 */
export default async function Page({
  params,
  searchParams,
}: OrgRouteParams & { searchParams: Promise<SearchParams> }) {
  const ctx = await openOrgPage(params, 'university');
  return guardOrgPage(async () => {
    const search = await searchParams;
    const roles = ASSIGNABLE_ROLES.university;
    const status = enumParam(search, STATUS_PARAM, STATUSES);
    const role = enumParam(search, ROLE_PARAM, roles);
    const filter = { ...(status ? { status } : {}), ...(role ? { role } : {}) };
    const [t, tUni, tRoles, first] = await Promise.all([
      getTranslations('members'),
      getTranslations('university.members'),
      getTranslations('org.roles'),
      fetchMine<listOrgMembersResponse>(
        getListOrgMembersUrl(ctx.orgId, { ...filter, limit: ORG_PAGE_SIZE }),
      ),
    ]);
    const query = { [STATUS_PARAM]: status, [ROLE_PARAM]: role };
    const contact = universityPlatformHint(ctx.role, ctx.platformAdmin)
      ? undefined
      : serverEnv().KORO_UNIVERSITY_CONTACT;
    return (
      <KurumListeSayfasi>
        <PanelBaslik>{tUni('title')}</PanelBaslik>
        <Ikincil>{tUni('intro')}</Ikincil>
        {contact ? (
          <LinkRow>
            <a href={contact}>{tUni('requestStaff')}</a>
          </LinkRow>
        ) : null}
        <FilterNav
          label={t('statusFilter')}
          path={ctx.paths.members}
          name={STATUS_PARAM}
          current={status}
          query={query}
          options={[
            { label: t('allStatuses') },
            ...STATUSES.map((value) => ({ value, label: tUni(`filters.${value}`) })),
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
          kind="university"
          actor={{ role: ctx.role, platformAdmin: ctx.platformAdmin, userId: ctx.userId }}
          filter={filter}
          first={first}
        />
      </KurumListeSayfasi>
    );
  });
}
