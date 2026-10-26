import { getTranslations } from 'next-intl/server';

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

/** Davetler (`listOrgInvitations` + oluştur + geri al; WEB-010). E-postalar kişisel veri: önbelleksiz. */
export default async function Page({ params }: OrgRouteParams) {
  const ctx = await openOrgPage(params, 'club');
  return guardOrgPage(async () => {
    const [t, first] = await Promise.all([
      getTranslations('members.invitations'),
      fetchMine<listOrgInvitationsResponse>(
        getListOrgInvitationsUrl(ctx.orgId, { limit: ORG_PAGE_SIZE }),
      ),
    ]);
    return (
      <main id="main">
        <h1>{t('title')}</h1>
        <InvitationForm orgId={ctx.orgId} kind="club" />
        <InvitationListView orgId={ctx.orgId} first={first} />
      </main>
    );
  });
}
