import { getTranslations } from 'next-intl/server';

import { adminTitle } from '@/features/admin/metadata';
import { type AdminRouteParams, openAdminPage } from '@/features/admin/server/context';
import { guardAdminPage } from '@/features/admin/server/guard';
import { TalentClosed } from '@/features/admin/talent/components/talent-closed';
import { TalentSubjectReport } from '@/features/admin/talent/components/talent-report';
import { talentApiState } from '@/features/admin/talent/server/state';

export const generateMetadata = adminTitle('talentSubject');

/**
 * Kişi bazlı talent raporu (WEB-018; `getTalentReport` + nötrleme/ters kayıt; yalnız talent denetçisi). Öznenin
 * kimliği adrese girmez: yalnız formun belleğinde.
 */
export default async function Page({ params }: AdminRouteParams) {
  const ctx = await openAdminPage(params);
  return guardAdminPage(async () => {
    const [t, state] = await Promise.all([getTranslations('admin.talent'), talentApiState()]);
    return (
      <main id="main">
        <h1>{t('report.pageTitle')}</h1>
        <p>{t('intro')}</p>
        {state === 'closed' ? <TalentClosed /> : <TalentSubjectReport reauth={ctx.reauth} />}
      </main>
    );
  });
}
