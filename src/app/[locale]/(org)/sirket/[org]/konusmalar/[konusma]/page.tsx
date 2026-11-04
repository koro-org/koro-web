import { getTranslations } from 'next-intl/server';
import { notFound } from 'next/navigation';

import { companyTitle } from '@/features/company/metadata';
import type { ConversationSurface } from '@/features/conversations/api';
import { ConversationView } from '@/features/conversations/components/conversation-view';
import { MESSAGE_PAGE_SIZE, studentName } from '@/features/conversations/model';
import { fetchMine } from '@/features/me/server/fetch';
import { openOrgPage, type OrgRouteParams } from '@/features/org/server/context';
import { guardOrgPage } from '@/features/org/server/guard';
import { Link } from '@/i18n/navigation';
import {
  getGetOrgConversationUrl,
  getListOrgConversationMessagesUrl,
  type getOrgConversationResponse,
  type listOrgConversationMessagesResponse,
} from '@/lib/api/generated/endpoints/messaging/messaging';
import { isUuid } from '@/lib/ids';

export const generateMetadata = companyTitle('conversation');

/**
 * Şirket konuşması (WEB-047; `getOrgConversation` + ilk mesaj sayfası, önbelleksiz). Bildirim bağlantısı
 * `/orgs/{org_id}/conversations/{conversation_id}` buraya gelir. Öğrenci düzey 3 profiline yalnız Go'nun
 * `student_user_id`'siyle bağlanır; başlık Go'nun `student_name`'i (şirket öğrenciyi düzey 3'te görürken; BE-162b),
 * yoksa "Öğrenci konuşması". Başka şirketin konuşması 404 (Go).
 */
export default async function Page({ params }: OrgRouteParams<{ konusma: string }>) {
  const ctx = await openOrgPage(params, 'company');
  const { konusma } = await params;
  if (!isUuid(konusma)) notFound();
  return guardOrgPage(async () => {
    const [t, conversation, first] = await Promise.all([
      getTranslations('conversations.detail'),
      fetchMine<getOrgConversationResponse>(getGetOrgConversationUrl(ctx.orgId, konusma)),
      fetchMine<listOrgConversationMessagesResponse>(
        getListOrgConversationMessagesUrl(ctx.orgId, konusma, { limit: MESSAGE_PAGE_SIZE }),
      ),
    ]);
    const surface: ConversationSurface = { kind: 'org', orgId: ctx.orgId };
    return (
      <main id="main">
        <p>
          <Link href={ctx.paths.company.conversations}>{t('back')}</Link>
        </p>
        <h1 dir="auto">{studentName(conversation) ?? t('studentTitle')}</h1>
        <ConversationView
          surface={surface}
          initial={conversation}
          first={first}
          studentProfileHref={
            conversation.student_user_id
              ? ctx.paths.company.student(conversation.student_user_id)
              : undefined
          }
        />
      </main>
    );
  });
}
