import { getTranslations } from 'next-intl/server';

import { AdminPage } from '@/features/admin/components/admin-page';
import { adminTitle } from '@/features/admin/metadata';
import { type AdminRouteParams, openAdminPage } from '@/features/admin/server/context';
import { guardAdminPage } from '@/features/admin/server/guard';
import { TalentClosed } from '@/features/admin/talent/components/talent-closed';
import { TalentConfigPanel } from '@/features/admin/talent/components/talent-config';
import { talentApiState } from '@/features/admin/talent/server/state';

export const generateMetadata = adminTitle('talentConfig');

/** Talent yapılandırması (WEB-018; `getTalentConfig`, `createTalentConfigVersion`; yalnız talent denetçisi). */
export default async function Page({ params }: AdminRouteParams) {
  const ctx = await openAdminPage(params);
  return guardAdminPage(async () => {
    const [t, state] = await Promise.all([getTranslations('admin.talent'), talentApiState()]);
    return (
      <AdminPage title={t('config.pageTitle')} intro={t('intro')}>
        {state === 'closed' ? <TalentClosed /> : <TalentConfigPanel reauth={ctx.reauth} />}
      </AdminPage>
    );
  });
}
