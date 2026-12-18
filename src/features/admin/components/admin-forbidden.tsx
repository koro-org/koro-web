import { getTranslations } from 'next-intl/server';

import { LinkRow } from '@/components/ui/link-row';
import { ForbiddenScreen } from '@/features/org/components/org-forbidden';
import { Link } from '@/i18n/navigation';
import { SECURITY_PATH } from '@/lib/routes';

import { loadAdminContext } from '../server/context';

/**
 * Yönetim sayfasında Go'nun 403'ü (WEB-015; ortak ekran `ForbiddenScreen`): rolün bu bölüme açık değil, oturum MFA'lı
 * değil (`authz.mfa_required` → oturumu doğrula; hesapta TOTP yoksa önce kurulum: güvenlik ayarları), break-glass
 * gerekçesi eksik, dört göz ihlali … Kod çevrilir, Go metni gösterilmez.
 */
export async function AdminForbidden({ code }: { code?: string }) {
  const [t, ctx] = await Promise.all([getTranslations('admin.forbidden'), loadAdminContext()]);
  const needsMfaSetup = code === 'authz.mfa_required' && !ctx.mfaEnabled;
  return (
    <ForbiddenScreen
      code={code}
      title={t('title')}
      fallback={ctx.roles.length > 0 ? t('body') : t('noRole')}
      stepUp={!needsMfaSetup}
    >
      {needsMfaSetup ? (
        <LinkRow>
          <Link href={SECURITY_PATH}>{t('mfaSetup')}</Link>
        </LinkRow>
      ) : null}
    </ForbiddenScreen>
  );
}
