import { getTranslations } from 'next-intl/server';

import { PanelSayfa } from '@/components/koro/panel/panel-p2';
import { YoneticiyeAcik } from '@/components/koro/panel/sayfa';
import { companyTitle } from '@/features/company/metadata';
import { companyAdminHint } from '@/features/company/roles';
import { UsageListView } from '@/features/entitlements/components/entitlement-list';
import { loadEntitlementsHeader } from '@/features/entitlements/components/entitlements-page';
import { ENTITLEMENT_FEATURES, FEATURE_PARAM } from '@/features/entitlements/params';
import { fetchMine } from '@/features/me/server/fetch';
import { enumParam, ORG_PAGE_SIZE, type SearchParams } from '@/features/org/list';
import { openOrgPage, type OrgRouteParams } from '@/features/org/server/context';
import { guardOrgPage } from '@/features/org/server/guard';
import {
  getListOrgEntitlementUsagesUrl,
  type listOrgEntitlementUsagesResponse,
} from '@/lib/api/generated/endpoints/entitlements/entitlements';

export const generateMetadata = companyTitle('usages');

/**
 * Hak kullanım kaydı (WEB-013 `listOrgEntitlementUsages` → WEB-114 koro-design `haklar.html` "Kullanım" sekmesi):
 * zaman · özellik · ± adet · neye (gönderi, gönderim, talep bağlantısı). Kimin harcadığı (`actor_user_id`) yalnız
 * platform/finans yöneticisine döner; panel göstermez.
 */
export default async function Page({
  params,
  searchParams,
}: OrgRouteParams & { searchParams: Promise<SearchParams> }) {
  const ctx = await openOrgPage(params, 'company');
  return guardOrgPage(async () => {
    const t = await getTranslations('entitlements');
    if (!companyAdminHint(ctx.role)) {
      return (
        <main id="main">
          <PanelSayfa genis>
            <YoneticiyeAcik page={t('title')} homeHref={ctx.paths.home} />
          </PanelSayfa>
        </main>
      );
    }
    const feature = enumParam(await searchParams, FEATURE_PARAM, ENTITLEMENT_FEATURES);
    const filter = feature ? { feature } : {};
    const [header, first] = await Promise.all([
      loadEntitlementsHeader(ctx, 'usage'),
      fetchMine<listOrgEntitlementUsagesResponse>(
        getListOrgEntitlementUsagesUrl(ctx.orgId, { ...filter, limit: ORG_PAGE_SIZE }),
      ),
    ]);
    return (
      <main id="main">
        <PanelSayfa genis>
          {header}
          <UsageListView orgId={ctx.orgId} filter={filter} first={first} />
        </PanelSayfa>
      </main>
    );
  });
}
