import { getTranslations } from 'next-intl/server';

import { AdminPage } from '@/features/admin/components/admin-page';
import { ADMIN_PAGE_SIZE, flagParam, HISTORY_PARAM } from '@/features/admin/list';
import { adminTitle } from '@/features/admin/metadata';
import { PlatformRoleListView } from '@/features/admin/platform-roles/components/role-list';
import { canHint } from '@/features/admin/roles';
import { type AdminRouteParams, openAdminPage } from '@/features/admin/server/context';
import { guardAdminPage } from '@/features/admin/server/guard';
import { fetchMine } from '@/features/me/server/fetch';
import { FilterNav } from '@/features/org/components/filter-nav';
import { enumParam, ROLE_PARAM, type SearchParams } from '@/features/org/list';
import {
  type adminListPlatformRolesResponse,
  getAdminListPlatformRolesUrl,
} from '@/lib/api/generated/endpoints/identity/identity';
import {
  type AdminListPlatformRolesParams,
  AdminListPlatformRolesRole,
} from '@/lib/api/generated/model';
import { ADMIN_PATHS } from '@/lib/routes';

export const generateMetadata = adminTitle('platformRoles');

const ROLES = Object.values(AdminListPlatformRolesRole);

/**
 * Platform rol atamaları (WEB-015; `adminListPlatformRoles`: DPO + pad). Varsayılan açık atamalar (bekleyen, yürürlükte,
 * geri alma bekleyen); `gecmis=1` geri alınan ve reddedilenleri de getirir. Süzgeç değerleri Go enum'ları (URL'de
 * kişisel veri yok). Rol vermek için kişinin hesap özetine gidilir (kullanıcı arama).
 */
export default async function Page({
  params,
  searchParams,
}: AdminRouteParams & { searchParams: Promise<SearchParams> }) {
  const ctx = await openAdminPage(params);
  return guardAdminPage(async () => {
    const search = await searchParams;
    const role = enumParam(search, ROLE_PARAM, ROLES);
    const history = flagParam(search, HISTORY_PARAM);
    const query: AdminListPlatformRolesParams = {
      ...(role ? { role } : {}),
      ...(history ? { include_revoked: true } : {}),
    };
    const [t, tRoles, first] = await Promise.all([
      getTranslations('admin.platformRoles'),
      getTranslations('admin.roles'),
      fetchMine<adminListPlatformRolesResponse>(
        getAdminListPlatformRolesUrl({ ...query, limit: ADMIN_PAGE_SIZE }),
      ),
    ]);
    const current = { [ROLE_PARAM]: role, [HISTORY_PARAM]: history ? '1' : undefined };
    return (
      <AdminPage title={t('title')} intro={t('intro')}>
        <FilterNav
          label={t('roleFilter')}
          path={ADMIN_PATHS.platformRoles}
          name={ROLE_PARAM}
          current={role}
          query={current}
          options={[
            { label: t('allRoles') },
            ...ROLES.map((value) => ({ value, label: tRoles(value) })),
          ]}
        />
        <FilterNav
          label={t('historyFilter')}
          path={ADMIN_PATHS.platformRoles}
          name={HISTORY_PARAM}
          current={history ? '1' : undefined}
          query={current}
          options={[{ label: t('openOnly') }, { value: '1', label: t('withHistory') }]}
        />
        <PlatformRoleListView
          key={`${role ?? ''}|${history}`}
          params={query}
          first={first}
          me={ctx.userId}
          canManage={canHint(ctx.roles, 'roleManage')}
          reauth={ctx.reauth}
        />
      </AdminPage>
    );
  });
}
