import { getTranslations } from 'next-intl/server';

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
      <main id="main">
        <h1>{t('config.pageTitle')}</h1>
        <p>{t('intro')}</p>
        {state === 'closed' ? <TalentClosed /> : <TalentConfigPanel reauth={ctx.reauth} />}
      </main>
    );
  });
}
