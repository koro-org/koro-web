import { getTranslations } from 'next-intl/server';
import { notFound } from 'next/navigation';

import { LinkRow } from '@/components/ui/link-row';
import { companyTitle } from '@/features/company/metadata';
import { EntitlementDetail } from '@/features/entitlements/components/entitlement-detail';
import { fetchMine } from '@/features/me/server/fetch';
import { openOrgPage, type OrgRouteParams } from '@/features/org/server/context';
import { guardOrgPage } from '@/features/org/server/guard';
import { Link } from '@/i18n/navigation';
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
        <LinkRow>
          <Link href={ctx.paths.company.entitlements}>{t('back')}</Link>
        </LinkRow>
        <h1>{t(`features.${entitlement.feature}`)}</h1>
        <EntitlementDetail entitlement={entitlement} />
      </main>
    );
  });
}
