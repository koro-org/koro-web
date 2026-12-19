import { getTranslations } from 'next-intl/server';

import { AdminPage } from '@/features/admin/components/admin-page';
import { adminTitle } from '@/features/admin/metadata';
import { type AdminRouteParams, openAdminPage } from '@/features/admin/server/context';
import { guardAdminPage } from '@/features/admin/server/guard';
import { IntegrationList } from '@/features/admin/system/components/integrations';
import { fetchMine } from '@/features/me/server/fetch';
import {
  type adminListIntegrationsResponse,
  getAdminListIntegrationsUrl,
} from '@/lib/api/generated/endpoints/billing/billing';

export const generateMetadata = adminTitle('integrations');

/** Entegrasyonlar (WEB-015; `adminListIntegrations`: hesap + belirteç durumu, gizli değer yok). Önbelleksiz. */
export default async function Page({ params }: AdminRouteParams) {
  const ctx = await openAdminPage(params);
  return guardAdminPage(async () => {
    const [t, list] = await Promise.all([
      getTranslations('admin.integrations'),
      fetchMine<adminListIntegrationsResponse>(getAdminListIntegrationsUrl()),
    ]);
    return (
      <AdminPage title={t('title')} intro={t('intro')}>
        <IntegrationList integrations={list.items} reauth={ctx.reauth} />
      </AdminPage>
    );
  });
}
