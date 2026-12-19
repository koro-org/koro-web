import { getLocale, getTranslations } from 'next-intl/server';

import { AdminPage } from '@/features/admin/components/admin-page';
import { adminTitle } from '@/features/admin/metadata';
import { type AdminRouteParams, openAdminPage } from '@/features/admin/server/context';
import { guardAdminPage } from '@/features/admin/server/guard';
import { TalentClosed } from '@/features/admin/talent/components/talent-closed';
import { TalentDistribution } from '@/features/admin/talent/components/talent-distribution';
import { talentApiState } from '@/features/admin/talent/server/state';
import { loadUniversityCatalog } from '@/features/profile/catalog';
import type { Locale } from '@/i18n/routing';

export const generateMetadata = adminTitle('talentDistribution');

/**
 * Talent bant dağılımı (WEB-018; `getTalentDistribution`, yalnız talent denetçisi). Sunucuda yalnız uçların açık olup
 * olmadığı yoklanır (gerekçesiz, veri yok); okuma tarayıcıdan, gerekçeyle. Üniversite seçenekleri public dizinden.
 */
export default async function Page({ params }: AdminRouteParams) {
  await openAdminPage(params);
  return guardAdminPage(async () => {
    const locale = (await getLocale()) as Locale;
    const [t, state, universities] = await Promise.all([
      getTranslations('admin.talent'),
      talentApiState(),
      loadUniversityCatalog(locale),
    ]);
    return (
      <AdminPage title={t('distribution.pageTitle')} intro={t('intro')}>
        {state === 'closed' ? (
          <TalentClosed />
        ) : (
          <TalentDistribution
            universities={universities.map((u) => ({ value: u.universityId, label: u.name }))}
          />
        )}
      </AdminPage>
    );
  });
}
