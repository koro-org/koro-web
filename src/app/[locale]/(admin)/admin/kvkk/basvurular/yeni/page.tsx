import { getTranslations } from 'next-intl/server';

import { AdminFormCard, AdminPage } from '@/features/admin/components/admin-page';
import { adminTitle } from '@/features/admin/metadata';
import { DsrCreateForm } from '@/features/admin/privacy/dsr/components/dsr-create-form';
import { canHint } from '@/features/admin/roles';
import { type AdminRouteParams, openAdminPage } from '@/features/admin/server/context';
import { guardAdminAction } from '@/features/admin/server/guard';
import { ADMIN_PATHS } from '@/lib/routes';

export const generateMetadata = adminTitle('newDataRequest');

/**
 * Elden/posta/KEP/e-posta başvurusunun kaydı (WEB-018; `adminCreateDataRequest`, yalnız DPO). Sunucuda okuma yok;
 * kişi bilgisi yalnız formun belleğinde. Yetki Go'da (rolü olmayana gönderimde 403). Başvuranın hesabını formda
 * arayıp seçme yalnız kullanıcı arama ipucu olan görevliye (WEB-180; `userSearch`). Kendi hesabı seçilemez.
 */
export default async function Page({ params }: AdminRouteParams) {
  const ctx = await openAdminPage(params);
  return guardAdminAction('dsrManage', async () => {
    const t = await getTranslations('admin.privacy.dsr.create');
    return (
      <AdminPage title={t('title')} back={{ href: ADMIN_PATHS.dataRequests, label: t('back') }}>
        <AdminFormCard>
          <DsrCreateForm canSearch={canHint(ctx.roles, 'userSearch')} selfId={ctx.userId} />
        </AdminFormCard>
      </AdminPage>
    );
  });
}
