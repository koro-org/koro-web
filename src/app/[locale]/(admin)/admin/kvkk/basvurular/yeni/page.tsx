import { getTranslations } from 'next-intl/server';

import { AdminFormCard, AdminPage } from '@/features/admin/components/admin-page';
import { adminTitle } from '@/features/admin/metadata';
import { DsrCreateForm } from '@/features/admin/privacy/dsr/components/dsr-create-form';
import { type AdminRouteParams, openAdminPage } from '@/features/admin/server/context';
import { ADMIN_PATHS } from '@/lib/routes';

export const generateMetadata = adminTitle('newDataRequest');

/**
 * Elden/posta/KEP/e-posta başvurusunun kaydı (WEB-018; `adminCreateDataRequest`, yalnız DPO). Sunucuda okuma yok;
 * kişi bilgisi yalnız formun belleğinde. Yetki Go'da (rolü olmayana gönderimde 403).
 */
export default async function Page({ params }: AdminRouteParams) {
  await openAdminPage(params);
  const t = await getTranslations('admin.privacy.dsr.create');
  return (
    <AdminPage
      title={t('title')}
      intro={t('intro')}
      back={{ href: ADMIN_PATHS.dataRequests, label: t('back') }}
    >
      <AdminFormCard>
        <DsrCreateForm />
      </AdminFormCard>
    </AdminPage>
  );
}
