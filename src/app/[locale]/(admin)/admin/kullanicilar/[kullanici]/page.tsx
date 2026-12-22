import { getLocale, getTranslations } from 'next-intl/server';
import { notFound } from 'next/navigation';

import { LinkRow } from '@/components/ui/link-row';
import { AdminPage } from '@/features/admin/components/admin-page';
import { adminTitle } from '@/features/admin/metadata';
import { GrantRoleForm } from '@/features/admin/platform-roles/components/grant-role-form';
import { canHint } from '@/features/admin/roles';
import { type AdminRouteParams, openAdminPage } from '@/features/admin/server/context';
import { guardAdminPage } from '@/features/admin/server/guard';
import { UserAccountActions } from '@/features/admin/users/components/user-actions';
import { UserRecords } from '@/features/admin/users/components/user-records';
import { UserSummary } from '@/features/admin/users/components/user-summary';
import { fetchMine } from '@/features/me/server/fetch';
import { loadUniversityCatalog } from '@/features/profile/catalog';
import type { Locale } from '@/i18n/routing';
import { Link } from '@/i18n/navigation';
import {
  type adminGetUserResponse,
  getAdminGetUserUrl,
} from '@/lib/api/generated/endpoints/identity/identity';
import { isUuid } from '@/lib/ids';
import { ADMIN_PATHS } from '@/lib/routes';

export const generateMetadata = adminTitle('user');

/**
 * Hesap özeti (WEB-015; `adminGetUser`, 03 §5.1 `identity.user.read`: destek, DPO, pad). Sunucuda önbelleksiz okunur;
 * kişinin adı başlığa girmez. Altında: hesap işlemleri (askıya alma, oturumları kapatma, MFA sıfırlama; dört göz, açık
 * istekler `pending_actions` ile sayfa açılışında),
 * platform rolü verme (pad), gerekçeli (break-glass) kayıt okumaları. Düğmeler rol ipucuna göre; karar Go'da.
 */
export default async function Page({ params }: AdminRouteParams<{ kullanici: string }>) {
  const ctx = await openAdminPage(params);
  const { kullanici } = await params;
  if (!isUuid(kullanici)) notFound();
  return guardAdminPage(async () => {
    const locale = (await getLocale()) as Locale;
    const [t, user] = await Promise.all([
      getTranslations('admin.users.detail'),
      fetchMine<adminGetUserResponse>(getAdminGetUserUrl(kullanici)),
    ]);
    const universityId = user.student.university_id;
    const universityName = universityId
      ? (await loadUniversityCatalog(locale)).find((u) => u.universityId === universityId)?.name
      : undefined;
    const self = user.user_id === ctx.userId;
    return (
      <AdminPage title={t('title')} back={{ href: ADMIN_PATHS.users, label: t('back') }}>
        <UserSummary user={user} universityName={universityName} />
        <UserAccountActions
          user={{
            user_id: user.user_id,
            status: user.status,
            mfa_enabled: user.mfa_enabled,
            sms_mfa_enabled: user.sms_mfa_enabled,
            platform_roles: user.platform_roles,
            pending_actions: user.pending_actions,
          }}
          me={ctx.userId}
          roles={ctx.roles}
          reauth={ctx.reauth}
        />
        {canHint(ctx.roles, 'roleManage') && !self ? (
          <GrantRoleForm userId={user.user_id} reauth={ctx.reauth} current={user.platform_roles} />
        ) : null}
        {canHint(ctx.roles, 'roleList') && user.platform_roles.length > 0 ? (
          <LinkRow>
            <Link href={ADMIN_PATHS.platformRoles}>{t('rolesLink')}</Link>
          </LinkRow>
        ) : null}
        <UserRecords userId={user.user_id} roles={ctx.roles} />
      </AdminPage>
    );
  });
}
