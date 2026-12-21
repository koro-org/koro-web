import { getTranslations } from 'next-intl/server';
import { notFound } from 'next/navigation';

import { PanelBaslik, PanelSayfa } from '@/components/koro/panel/panel-p2';
import { companyTitle } from '@/features/company/metadata';
import { EntitlementDetail } from '@/features/entitlements/components/entitlement-detail';
import { fetchMine } from '@/features/me/server/fetch';
import { openOrgPage, type OrgRouteParams } from '@/features/org/server/context';
import { guardOrgPage } from '@/features/org/server/guard';
import {
  getGetOrgEntitlementUrl,
  type getOrgEntitlementResponse,
} from '@/lib/api/generated/endpoints/entitlements/entitlements';
import { isUuid } from '@/lib/ids';

export const generateMetadata = companyTitle('entitlement');

/** Tek hak (WEB-013; `getOrgEntitlement`). */
export default async function Page({ params }: OrgRouteParams<{ hak: string }>) {
  const ctx = await openOrgPage(params, 'company');
  const { hak } = await params;
  if (!isUuid(hak)) notFound();
  return guardOrgPage(async () => {
    const [t, entitlement] = await Promise.all([
      getTranslations('entitlements'),
      fetchMine<getOrgEntitlementResponse>(getGetOrgEntitlementUrl(ctx.orgId, hak)),
    ]);
    return (
      <main id="main">
        <PanelSayfa genis>
          <PanelBaslik geri={{ href: ctx.paths.company.entitlements, label: t('back') }}>
            {t(`features.${entitlement.feature}`)}
          </PanelBaslik>
          <EntitlementDetail entitlement={entitlement} />
        </PanelSayfa>
      </main>
    );
  });
}
