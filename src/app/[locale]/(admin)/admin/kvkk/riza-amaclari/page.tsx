import { getTranslations } from 'next-intl/server';

import { AdminPage } from '@/features/admin/components/admin-page';
import { adminTitle } from '@/features/admin/metadata';
import { ConsentPurposes } from '@/features/admin/privacy/components/consent-purposes';
import { canHint } from '@/features/admin/roles';
import { type AdminRouteParams, openAdminPage } from '@/features/admin/server/context';
import { guardAdminPage } from '@/features/admin/server/guard';
import { fetchMine } from '@/features/me/server/fetch';
import {
  type adminListConsentPurposesResponse,
  getAdminListConsentPurposesUrl,
} from '@/lib/api/generated/endpoints/consent/consent';

export const generateMetadata = adminTitle('consentPurposes');

/** Rıza amaçları (WEB-018; `adminListConsentPurposes`, DPO). Kişi verisi yok; önbelleksiz. */
export default async function Page({ params }: AdminRouteParams) {
  const ctx = await openAdminPage(params);
  return guardAdminPage(async () => {
    const [t, purposes] = await Promise.all([
      getTranslations('admin.privacy.purposes'),
      fetchMine<adminListConsentPurposesResponse>(getAdminListConsentPurposesUrl()),
    ]);
    return (
      <AdminPage title={t('title')} intro={t('intro')}>
        <ConsentPurposes
          purposes={purposes.items}
          reauth={ctx.reauth}
          canManage={canHint(ctx.roles, 'purposeManage')}
        />
      </AdminPage>
    );
  });
}
