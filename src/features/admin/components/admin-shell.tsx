import { getTranslations } from 'next-intl/server';

import { NavDisclosure } from '@/components/shell/nav-disclosure';
import { Badge } from '@/components/ui/badge';
import { Notice } from '@/components/ui/notice';
import { Link } from '@/i18n/navigation';
import { ADMIN_PATH, DASHBOARD_PATH, SECURITY_PATH } from '@/lib/routes';

import { adminNavGroups } from '../nav';
import { loadAdminContext } from '../server/context';
import { AdminNav } from './admin-nav';
import { PlatformRoleName } from './platform-role-name';

/**
 * Yönetim panelinin yan menüsü (layout `aside`; WEB-015, WEB-048: dar ekranda gezinme "Yönetim menüsü" arkasında): kişisel alana dönüş, oturumdaki kullanıcının platform rolleri (ipucu),
 * MFA uyarısı (platform rolleri MFA'lı oturum ister: TOTP kurulu değilse her yönetim isteği 403 `authz.mfa_required`
 * alır ve oturum doğrulanamaz; 03 §6.4) ve role göre süzülmüş bölümlü gezinme. Rolü olmayana gezinme gösterilmez,
 * nedeni yazılır. Yetki kararı yok: sayfalar her okumada Go'nun cevabını çizer.
 */
export async function AdminShell() {
  const [ctx, t, tNav] = await Promise.all([
    loadAdminContext(),
    getTranslations('admin.shell'),
    getTranslations('admin.nav'),
  ]);
  const groups = adminNavGroups(ctx.roles).map((group) => ({
    key: group.key,
    label: tNav(`groups.${group.key}`),
    items: group.items.map((item) => ({ href: item.href, label: tNav(`items.${item.key}`) })),
  }));
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-2 rounded-lg border bg-card p-4 text-sm">
        <p className="flex flex-col gap-1">
          <Link href={ADMIN_PATH}>{t('home')}</Link>
          <Link href={DASHBOARD_PATH}>{t('dashboard')}</Link>
        </p>
        {ctx.roles.length > 0 ? (
          <p className="flex flex-wrap items-center gap-1">
            {t('yourRoles')}{' '}
            {ctx.roles.map((role) => (
              <Badge key={role}>
                <PlatformRoleName role={role} />
              </Badge>
            ))}
          </p>
        ) : (
          <p>{t('noRoles')}</p>
        )}
      </div>
      {ctx.roles.length > 0 && !ctx.mfaEnabled ? (
        <Notice variant="warning" role="status">
          {t('mfaMissing')} <Link href={SECURITY_PATH}>{t('mfaSetup')}</Link>
        </Notice>
      ) : null}
      {groups.length > 0 ? (
        <NavDisclosure label={t('menu')}>
          <AdminNav label={tNav('label')} groups={groups} />
        </NavDisclosure>
      ) : null}
    </div>
  );
}
