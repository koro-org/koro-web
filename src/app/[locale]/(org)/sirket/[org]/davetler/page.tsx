import { getTranslations } from 'next-intl/server';

import { PanelBaslik, PanelSayfa } from '@/components/koro/panel/panel-p2';
import { BosDurum } from '@/components/koro/bos-durum';
import { buttonVariants } from '@/components/ui/button';
import { companyAdminHint } from '@/features/company/roles';
import { fetchMine } from '@/features/me/server/fetch';
import { CompanyInvitationTable, InviteSheet } from '@/features/members/components/company-team';
import { ORG_PAGE_SIZE } from '@/features/org/list';
import { orgTitle } from '@/features/org/metadata';
import { openOrgPage, type OrgRouteParams } from '@/features/org/server/context';
import { guardOrgPage } from '@/features/org/server/guard';
import { Link } from '@/i18n/navigation';
import {
  getListOrgInvitationsUrl,
  type listOrgInvitationsResponse,
} from '@/lib/api/generated/endpoints/orgs/orgs';

export const generateMetadata = orgTitle('invitations');

/**
 * Ayarlar → Davetler (WEB-013 → WEB-114 koro-design `ayarlar.html` `adim=davetler`): "Davet et" + bekleyen davetler
 * tablosu (geri çekme onay penceresinde). E-postalar kişisel veri: önbelleksiz. Recruiter'a "yalnız şirket
 * yöneticilerine açık" (sekme menüde de gizli; Go zaten 403 döner).
 */
export default async function Page({ params }: OrgRouteParams) {
  const ctx = await openOrgPage(params, 'company');
  return guardOrgPage(async () => {
    const t = await getTranslations('company.settings');
    if (!companyAdminHint(ctx.role)) {
      return (
        <main id="main">
          <PanelSayfa genis>
            <PanelBaslik>{t('title')}</PanelBaslik>
            <BosDurum
              kind="start"
              title={t('invitations.adminOnly')}
              description={t('adminOnlyBody')}
              action={
                <Link
                  href={ctx.paths.profile}
                  className={buttonVariants({ variant: 'secondary', size: 'sm' })}
                >
                  {t('backToProfile')}
                </Link>
              }
            />
          </PanelSayfa>
        </main>
      );
    }
    const first = await fetchMine<listOrgInvitationsResponse>(
      getListOrgInvitationsUrl(ctx.orgId, { limit: ORG_PAGE_SIZE }),
    );
    return (
      <main id="main">
        <PanelSayfa genis>
          <PanelBaslik sag={<InviteSheet orgId={ctx.orgId} />}>{t('title')}</PanelBaslik>
          <CompanyInvitationTable orgId={ctx.orgId} first={first} />
        </PanelSayfa>
      </main>
    );
  });
}
