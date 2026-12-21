import { getTranslations } from 'next-intl/server';

import { ForbiddenScreen } from '@/features/org/components/org-forbidden';

import { loadAdminContext } from '../server/context';

/**
 * Yönetim sayfasında Go'nun 403'ü (WEB-015; ortak ekran `ForbiddenScreen`): rolün bu bölüme açık değil, oturum MFA'lı
 * değil (`authz.mfa_required` → kurulum ya da kod), break-glass gerekçesi eksik, dört göz ihlali … Kod çevrilir, Go
 * metni gösterilmez.
 */
export async function AdminForbidden({ code }: { code?: string }) {
  const [t, ctx] = await Promise.all([getTranslations('admin.forbidden'), loadAdminContext()]);
  return (
    <ForbiddenScreen
      code={code}
      title={t('title')}
      fallback={ctx.roles.length > 0 ? t('body') : t('noRole')}
    />
  );
}
