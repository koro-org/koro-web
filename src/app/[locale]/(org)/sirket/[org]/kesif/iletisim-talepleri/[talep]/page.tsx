import { getTranslations } from 'next-intl/server';
import { notFound } from 'next/navigation';

import { PanelBaslik, PanelSayfa } from '@/components/koro/panel/panel-p2';
import { getCurrentUser } from '@/features/auth/server/current-user';
import { ContactRequestDetail } from '@/features/contact-requests/components/contact-request-detail';
import { companyTitle } from '@/features/company/metadata';
import { fetchMine } from '@/features/me/server/fetch';
import { openOrgPage, type OrgRouteParams } from '@/features/org/server/context';
import { guardCompanyStudentPage } from '@/features/org/server/guard';
import {
  getGetSentContactRequestUrl,
  type getSentContactRequestResponse,
} from '@/lib/api/generated/endpoints/messaging/messaging';
import { isUuid } from '@/lib/ids';

export const generateMetadata = companyTitle('contactRequest');

/**
 * İletişim talebi (WEB-013; `getSentContactRequest` + geri çekme). Önbelleksiz; mesaj yalnız bu sayfada. Kabul
 * edilmişse konuşmasına bağlantı (WEB-047; Go'nun `conversation_id`'si, BE-162b).
 */
export default async function Page({ params }: OrgRouteParams<{ talep: string }>) {
  const ctx = await openOrgPage(params, 'company');
  const { talep } = await params;
  if (!isUuid(talep)) notFound();
  return guardCompanyStudentPage(ctx.org, async () => {
    const [t, request, me] = await Promise.all([
      getTranslations('contactRequests.detail'),
      fetchMine<getSentContactRequestResponse>(getGetSentContactRequestUrl(ctx.orgId, talep)),
      getCurrentUser(),
    ]);
    return (
      <main id="main">
        <PanelSayfa genis>
          <PanelBaslik geri={{ href: ctx.paths.company.contactRequests, label: t('back') }}>
            {request.subject}
          </PanelBaslik>
          <ContactRequestDetail
            orgId={ctx.orgId}
            request={request}
            paths={ctx.paths.company}
            userId={me.user_id}
          />
        </PanelSayfa>
      </main>
    );
  });
}
