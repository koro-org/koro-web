import { getTranslations } from 'next-intl/server';

import { AdminPage } from '@/features/admin/components/admin-page';
import { CreateServiceForm, ServiceList } from '@/features/admin/catalog/components/services';
import { adminTitle } from '@/features/admin/metadata';
import { canHint } from '@/features/admin/roles';
import { type AdminRouteParams, openAdminPage } from '@/features/admin/server/context';
import { guardAdminAction } from '@/features/admin/server/guard';
import { fetchMine } from '@/features/me/server/fetch';
import {
  getListServicesUrl,
  type listServicesResponse,
} from '@/lib/api/generated/endpoints/catalog/catalog';

export const generateMetadata = adminTitle('services');

/**
 * Hizmet türleri (WEB-015; `listServices`: platform ve finans yöneticisine bütün hizmetler KDV profiliyle). Önbelleksiz.
 */
export default async function Page({ params }: AdminRouteParams) {
  const ctx = await openAdminPage(params);
  return guardAdminAction('serviceManage', async () => {
    const [t, list] = await Promise.all([
      getTranslations('admin.services'),
      fetchMine<listServicesResponse>(getListServicesUrl()),
    ]);
    const canReview = canHint(ctx.roles, 'serviceAccountingReview');
    return (
      <AdminPage title={t('title')}>
        <ServiceList services={list.items} canReview={canReview} />
        <CreateServiceForm canReview={canReview} />
      </AdminPage>
    );
  });
}
