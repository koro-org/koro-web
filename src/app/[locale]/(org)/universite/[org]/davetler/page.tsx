import { getTranslations } from 'next-intl/server';

import { PanelBaslik, PanelSayfa } from '@/components/koro/panel/panel-p2';
import { LinkRow } from '@/components/ui/link-row';
import { InvitationForm, InvitationListView } from '@/features/members/components/invitations';
import { fetchMine } from '@/features/me/server/fetch';
import { ORG_PAGE_SIZE } from '@/features/org/list';
import { orgTitle } from '@/features/org/metadata';
import { universityPlatformHint } from '@/features/org/roles';
import { openOrgPage, type OrgRouteParams } from '@/features/org/server/context';
import { guardOrgPage } from '@/features/org/server/guard';
import { Link } from '@/i18n/navigation';
import { serverEnv } from '@/lib/env';
import {
  getListOrgInvitationsUrl,
  type listOrgInvitationsResponse,
} from '@/lib/api/generated/endpoints/orgs/orgs';

export const generateMetadata = orgTitle('invitations');

/**
 * Üniversite davetleri (WEB-014; WEB-010 bileşenleri). Temsilci ve kariyer merkezi rolünü yalnız platform yöneticisi
 * verir (03 k5). Temsilciye açıklama, Koro ekibine yazma bağlantısı (`KORO_UNIVERSITY_CONTACT`, ayarlıysa; WEB-182) ve
 * ekibe dönüş, listeyi okuyanlara yine Go'nun kararı.
 * E-postalar kişisel veri: önbelleksiz.
 */
export default async function Page({ params }: OrgRouteParams) {
  const ctx = await openOrgPage(params, 'university');
  if (!universityPlatformHint(ctx.role, ctx.platformAdmin)) {
    const t = await getTranslations('university.members');
    const contact = serverEnv().KORO_UNIVERSITY_CONTACT;
    return (
      <main id="main">
        <PanelSayfa>
          <PanelBaslik>{t('invitationsByPlatform')}</PanelBaslik>
          {contact ? (
            <LinkRow>
              <a href={contact}>{t('requestStaff')}</a>
            </LinkRow>
          ) : null}
          <LinkRow>
            {ctx.role === 'university_rep' ? (
              <Link href={ctx.paths.members}>{t('backToTeam')}</Link>
            ) : (
              <Link href={ctx.paths.home}>{t('backToOverview')}</Link>
            )}
          </LinkRow>
        </PanelSayfa>
      </main>
    );
  }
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
