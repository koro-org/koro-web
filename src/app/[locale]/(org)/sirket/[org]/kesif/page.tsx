import { getLocale, getTranslations } from 'next-intl/server';

import { PanelBaslik, PanelSayfa } from '@/components/koro/panel/panel-p2';
import { companyTitle } from '@/features/company/metadata';
import { companyAdminHint } from '@/features/company/roles';
import { DiscoverySearch } from '@/features/discovery/components/discovery-search';
import { openOrgPage, type OrgRouteParams } from '@/features/org/server/context';
import { guardCompanyStudentPage } from '@/features/org/server/guard';
import { loadSkillCatalog, loadUniversityCatalog } from '@/features/profile/catalog';

export const generateMetadata = companyTitle('discovery');

/**
 * Keşif (WEB-013 `searchDiscovery` → WEB-114 koro-design `kesif.html`): satır içi ölçütler + "Ara", aday kartları.
 * Sunucu yalnız herkese açık seçenek listelerini (üniversite, beceri kataloğu) okur; arama ve sonuçlar tarayıcıda,
 * bileşen belleğinde (`DiscoverySearch`: adres/önbellek/depo yok). Hak yoksa arama 403 `entitlements.not_entitled`
 * döner ve "Keşif erişimin yok." hâli çizilir.
 */
export default async function Page({ params }: OrgRouteParams) {
  const ctx = await openOrgPage(params, 'company');
  return guardCompanyStudentPage(ctx.org, async () => {
    const locale = await getLocale();
    const [t, universities, skills] = await Promise.all([
      getTranslations('discovery'),
      loadUniversityCatalog(locale),
      loadSkillCatalog(locale),
    ]);
    return (
      <main id="main">
        <PanelSayfa genis>
          <PanelBaslik>{t('title')}</PanelBaslik>
          <DiscoverySearch
            orgId={ctx.orgId}
            universities={universities.map((u) => ({ value: u.universityId, label: u.name }))}
            skills={[...skills]
              .sort((a, b) => a.name.localeCompare(b.name, locale))
              .map((s) => ({ value: s.skillId, label: s.name }))}
            admin={companyAdminHint(ctx.role)}
          />
        </PanelSayfa>
      </main>
    );
  });
}
