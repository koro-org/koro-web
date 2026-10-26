import { getLocale, getTranslations } from 'next-intl/server';

import { companyTitle } from '@/features/company/metadata';
import { DiscoverySearch } from '@/features/discovery/components/discovery-search';
import { EntitlementAvailability } from '@/features/entitlements/components/availability';
import { fetchMine } from '@/features/me/server/fetch';
import { openOrgPage, type OrgRouteParams } from '@/features/org/server/context';
import { guardOrgPage } from '@/features/org/server/guard';
import { loadSkillCatalog, loadUniversityCatalog } from '@/features/profile/catalog';
import { Link } from '@/i18n/navigation';
import {
  getListOrgEntitlementsUrl,
  type listOrgEntitlementsResponse,
} from '@/lib/api/generated/endpoints/entitlements/entitlements';

export const generateMetadata = companyTitle('discovery');

/**
 * Keşif (WEB-013; `searchDiscovery`, BE-051/102): takma adlı öğrenci profilleri. Sunucu yalnız herkese açık seçenek
 * listelerini (üniversite, beceri kataloğu) ve şirketin hak özetini okur; arama ve sonuçlar tarayıcıda, bileşen
 * belleğinde (`DiscoverySearch`: adres/önbellek/depo yok). Hak yoksa arama 403 `entitlements.not_entitled` döner.
 */
export default async function Page({ params }: OrgRouteParams) {
  const ctx = await openOrgPage(params, 'company');
  return guardOrgPage(async () => {
    const locale = await getLocale();
    const [t, entitlements, universities, skills] = await Promise.all([
      getTranslations('discovery'),
      fetchMine<listOrgEntitlementsResponse>(getListOrgEntitlementsUrl(ctx.orgId, { limit: 1 })),
      loadUniversityCatalog(locale),
      loadSkillCatalog(locale),
    ]);
    return (
      <main id="main">
        <h1>{t('title')}</h1>
        <p>{t('intro')}</p>
        <EntitlementAvailability
          available={entitlements.available}
          only={['discovery_access', 'contact_request']}
        />
        <p>
          <Link href={ctx.paths.offerings}>{t('buyLink')}</Link>
        </p>
        <DiscoverySearch
          orgId={ctx.orgId}
          universities={universities.map((u) => ({ value: u.universityId, label: u.name }))}
          skills={[...skills]
            .sort((a, b) => a.name.localeCompare(b.name, locale))
            .map((s) => ({ value: s.skillId, label: s.name }))}
          canContact={ctx.management}
        />
      </main>
    );
  });
}
