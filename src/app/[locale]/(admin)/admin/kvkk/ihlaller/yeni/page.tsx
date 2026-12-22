import { getTranslations } from 'next-intl/server';

import { AdminFormCard, AdminPage } from '@/features/admin/components/admin-page';
import { adminTitle } from '@/features/admin/metadata';
import { BreachCreateForm } from '@/features/admin/privacy/breaches/components/breach-forms';
import { type AdminRouteParams, openAdminPage } from '@/features/admin/server/context';
import { guardAdminAction } from '@/features/admin/server/guard';
import { ADMIN_PATHS } from '@/lib/routes';

export const generateMetadata = adminTitle('newBreach');

/**
 * İhlal kaydı aç (WEB-018; `adminCreateBreach`: DPO + pad). Sorumlu varsayılan olarak oturumdaki kişi. Kayıt açılınca
 * Go DPO'yu ve platform yöneticilerini hemen, sonra 48/24/6 saat kala yeniden uyarır. Sunucuda okuma yok.
 */
export default async function Page({ params }: AdminRouteParams) {
  const ctx = await openAdminPage(params);
  return guardAdminAction('breachManage', async () => {
    const t = await getTranslations('admin.privacy.breaches');
    return (
      <AdminPage title={t('createTitle')} back={{ href: ADMIN_PATHS.breaches, label: t('back') }}>
        <AdminFormCard>
          <BreachCreateForm me={ctx.userId} />
        </AdminFormCard>
      </AdminPage>
    );
  });
}
