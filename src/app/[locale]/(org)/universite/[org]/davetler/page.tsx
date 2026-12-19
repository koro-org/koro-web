import { getTranslations } from 'next-intl/server';

import { PanelBaslik, PanelSayfa } from '@/components/koro/panel/panel-p2';
import { InvitationForm, InvitationListView } from '@/features/members/components/invitations';
import { fetchMine } from '@/features/me/server/fetch';
import { ORG_PAGE_SIZE } from '@/features/org/list';
import { orgTitle } from '@/features/org/metadata';
import { openOrgPage, type OrgRouteParams } from '@/features/org/server/context';
import { guardOrgPage } from '@/features/org/server/guard';
import {
  getListOrgInvitationsUrl,
  type listOrgInvitationsResponse,
} from '@/lib/api/generated/endpoints/orgs/orgs';

export const generateMetadata = orgTitle('invitations');

/**
 * Üniversite davetleri (WEB-014; WEB-010 bileşenleri). Temsilci ve kariyer merkezi rolünü yalnız platform yöneticisi
 * verir (03 k5): Go temsilciye 403 döner (`OrgForbidden`); sayfa gezinmede yok, genel bakıştan platform yöneticisine
 * açılır. E-postalar kişisel veri: önbelleksiz.
 */
export default async function Page({ params }: OrgRouteParams) {
  const ctx = await openOrgPage(params, 'university');
  return guardOrgPage(async () => {
    const [t, first] = await Promise.all([
      getTranslations('members.invitations'),
      fetchMine<listOrgInvitationsResponse>(
        getListOrgInvitationsUrl(ctx.orgId, { limit: ORG_PAGE_SIZE }),
      ),
    ]);
    return (
      <main id="main">
        <PanelSayfa>
          <PanelBaslik>{t('title')}</PanelBaslik>
          <InvitationForm orgId={ctx.orgId} kind="university" />
          <InvitationListView orgId={ctx.orgId} first={first} />
        </PanelSayfa>
      </main>
    );
  });
}
