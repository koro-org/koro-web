import { getTranslations } from 'next-intl/server';
import { notFound } from 'next/navigation';

import { getCurrentUser } from '@/features/auth/server/current-user';
import { ContactRequestDetail } from '@/features/contact-requests/components/contact-request-detail';
import { companyTitle } from '@/features/company/metadata';
import { conversationForRequest } from '@/features/conversations/server/read';
import { fetchMine } from '@/features/me/server/fetch';
import { openOrgPage, type OrgRouteParams } from '@/features/org/server/context';
import { guardOrgPage } from '@/features/org/server/guard';
import { Link } from '@/i18n/navigation';
import {
  getGetSentContactRequestUrl,
  type getSentContactRequestResponse,
} from '@/lib/api/generated/endpoints/messaging/messaging';
import { isUuid } from '@/lib/ids';

export const generateMetadata = companyTitle('contactRequest');

/**
 * İletişim talebi (WEB-013; `getSentContactRequest` + geri çekme). Önbelleksiz; mesaj yalnız bu sayfada. Kabul
 * edilmişse konuşmasına bağlantı (WEB-047).
 */
export default async function Page({ params }: OrgRouteParams<{ talep: string }>) {
  const ctx = await openOrgPage(params, 'company');
  const { talep } = await params;
  if (!isUuid(talep)) notFound();
  return guardOrgPage(async () => {
    const [t, request, me] = await Promise.all([
      getTranslations('contactRequests.detail'),
      fetchMine<getSentContactRequestResponse>(getGetSentContactRequestUrl(ctx.orgId, talep)),
      getCurrentUser(),
    ]);
    const conversationId =
      request.status === 'accepted'
        ? await conversationForRequest({ kind: 'org', orgId: ctx.orgId }, request.request_id)
        : undefined;
    return (
      <main id="main">
        <p>
          <Link href={ctx.paths.company.contactRequests}>{t('back')}</Link>
        </p>
        <ContactRequestDetail
          orgId={ctx.orgId}
          request={request}
          paths={ctx.paths.company}
          userId={me.user_id}
          conversationId={conversationId}
        />
      </main>
    );
  });
}
