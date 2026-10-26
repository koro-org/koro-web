import { getTranslations } from 'next-intl/server';

import { Link } from '@/i18n/navigation';
import { ADMIN_PATH, DASHBOARD_PATH, SECURITY_PATH } from '@/lib/routes';

import { adminNavGroups } from '../nav';
import { loadAdminContext } from '../server/context';
import { AdminNav } from './admin-nav';
import { PlatformRoleName } from './platform-role-name';

/**
 * Yönetim panelinin çerçevesi (layout; WEB-015): kişisel alana dönüş, oturumdaki kullanıcının platform rolleri (ipucu),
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
    <div>
      <p>
        <Link href={DASHBOARD_PATH}>{t('dashboard')}</Link> ·{' '}
        <Link href={ADMIN_PATH}>{t('home')}</Link>
      </p>
      {ctx.roles.length > 0 ? (
        <p>
          {t('yourRoles')}{' '}
          {ctx.roles.map((role, i) => (
            <span key={role}>
              {i > 0 ? ', ' : null}
              <PlatformRoleName role={role} />
            </span>
          ))}
        </p>
      ) : (
        <p>{t('noRoles')}</p>
      )}
      {ctx.roles.length > 0 && !ctx.mfaEnabled ? (
        <p role="status">
          {t('mfaMissing')} <Link href={SECURITY_PATH}>{t('mfaSetup')}</Link>
        </p>
      ) : null}
      {groups.length > 0 ? <AdminNav label={tNav('label')} groups={groups} /> : null}
    </div>
  );
}
