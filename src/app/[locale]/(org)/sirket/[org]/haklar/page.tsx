import { getTranslations } from 'next-intl/server';

import { PanelSayfa } from '@/components/koro/panel/panel-p2';
import { YoneticiyeAcik } from '@/components/koro/panel/sayfa';
import { companyTitle } from '@/features/company/metadata';
import { companyAdminHint } from '@/features/company/roles';
import { EntitlementListView } from '@/features/entitlements/components/entitlement-list';
import { loadEntitlementsHeader } from '@/features/entitlements/components/entitlements-page';
import {
  ENTITLEMENT_FEATURES,
  ENTITLEMENT_STATUSES,
  FEATURE_PARAM,
} from '@/features/entitlements/params';
import { fetchMine } from '@/features/me/server/fetch';
import { enumParam, ORG_PAGE_SIZE, type SearchParams, STATUS_PARAM } from '@/features/org/list';
import { openOrgPage, type OrgRouteParams } from '@/features/org/server/context';
import { guardOrgPage } from '@/features/org/server/guard';
import {
  getListOrgEntitlementsUrl,
  type listOrgEntitlementsResponse,
} from '@/lib/api/generated/endpoints/entitlements/entitlements';

export const generateMetadata = companyTitle('entitlements');

/**
 * Şirketin hakları (WEB-013 `listOrgEntitlements` → WEB-114 koro-design `haklar.html`): "Hak satın al", "Kalan
 * haklar" ölçerleri, "Haklar | Kullanım" sekmeleri ve hak tablosu. Adresteki `ozellik`/`durum` süzgeci (bildirim
 * bağlantıları) korunur. Recruiter'a "yalnız yöneticilere açık" ekranı.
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
    const search = await searchParams;
    const feature = enumParam(search, FEATURE_PARAM, ENTITLEMENT_FEATURES);
    const status = enumParam(search, STATUS_PARAM, ENTITLEMENT_STATUSES);
    const filter = { ...(feature ? { feature } : {}), ...(status ? { status } : {}) };
    const [header, first] = await Promise.all([
      loadEntitlementsHeader(ctx, 'list'),
      fetchMine<listOrgEntitlementsResponse>(
        getListOrgEntitlementsUrl(ctx.orgId, { ...filter, limit: ORG_PAGE_SIZE }),
      ),
    ]);
    return (
      <main id="main">
        <PanelSayfa genis>
          {header}
          <EntitlementListView
            orgId={ctx.orgId}
            filter={filter}
            first={{ items: first.items, next_cursor: first.next_cursor }}
          />
        </PanelSayfa>
      </main>
    );
  });
}
