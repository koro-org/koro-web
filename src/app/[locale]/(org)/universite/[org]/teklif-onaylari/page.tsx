import { getTranslations } from 'next-intl/server';

import { Ikincil, PanelBaslik, PanelSayfa } from '@/components/koro/panel/panel-p2';
import { fetchMine } from '@/features/me/server/fetch';
import { ORG_PAGE_SIZE } from '@/features/org/list';
import { orgTitle } from '@/features/org/metadata';
import { openOrgPage, type OrgRouteParams } from '@/features/org/server/context';
import { guardOrgPage } from '@/features/org/server/guard';
import { OfferingApprovalList } from '@/features/university/components/offering-approvals';
import {
  getListUniversityOfferingApprovalsUrl,
  type listUniversityOfferingApprovalsResponse,
} from '@/lib/api/generated/endpoints/catalog/catalog';

export const generateMetadata = orgTitle('offeringApprovals');

/** Kulüp tekliflerinin üniversite onayı (WEB-014; `listUniversityOfferingApprovals`, yalnız temsilci). */
export default async function Page({ params }: OrgRouteParams) {
  const ctx = await openOrgPage(params, 'university');
  return guardOrgPage(async () => {
    const [t, first] = await Promise.all([
      getTranslations('university.approvals'),
      fetchMine<listUniversityOfferingApprovalsResponse>(
        getListUniversityOfferingApprovalsUrl(ctx.orgId, { limit: ORG_PAGE_SIZE }),
      ),
    ]);
    return (
      <main id="main">
        <PanelSayfa genis>
          <PanelBaslik>{t('title')}</PanelBaslik>
          <Ikincil>{t('intro')}</Ikincil>
          <OfferingApprovalList orgId={ctx.orgId} first={first} />
        </PanelSayfa>
      </main>
    );
  });
}
