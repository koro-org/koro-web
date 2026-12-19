import { notFound } from 'next/navigation';

import { PanelSayfa } from '@/components/koro/panel/panel-p2';
import { companyTitle } from '@/features/company/metadata';
import type { ConversationSurface } from '@/features/conversations/api';
import { loadCompanyMessages } from '@/features/conversations/components/company-messages';
import { ConversationView } from '@/features/conversations/components/conversation-view';
import { MESSAGE_PAGE_SIZE } from '@/features/conversations/model';
import { fetchMine } from '@/features/me/server/fetch';
import { openOrgPage, type OrgRouteParams } from '@/features/org/server/context';
import { guardCompanyStudentPage } from '@/features/org/server/guard';
import {
  getGetOrgConversationUrl,
  getListOrgConversationMessagesUrl,
  type getOrgConversationResponse,
  type listOrgConversationMessagesResponse,
} from '@/lib/api/generated/endpoints/messaging/messaging';
import { isUuid } from '@/lib/ids';

export const generateMetadata = companyTitle('conversation');

/**
 * Şirket konuşması (WEB-047; `getOrgConversation` + ilk mesaj sayfası, önbelleksiz → WEB-114 koro-design
 * `mesajlar.html` bölünmüş görünüm): solda konuşma listesi (bu konuşma seçili, durumunun sekmesi), sağda
 * `ConversationView` (başlıkta öğrenci adı Go'nun `student_name`'i, yoksa "Öğrenci konuşması", kapat/sessize al;
 * mesajlar, şikâyet, yazma kutusu). Bildirim bağlantısı `/orgs/{org_id}/conversations/{conversation_id}` buraya
 * gelir. Öğrenci düzey 3 profiline yalnız Go'nun `student_user_id`'siyle bağlanır. Başka şirketin konuşması 404 (Go).
 */
export default async function Page({ params }: OrgRouteParams<{ konusma: string }>) {
  const ctx = await openOrgPage(params, 'company');
  const { konusma } = await params;
  if (!isUuid(konusma)) notFound();
  return guardCompanyStudentPage(ctx.org, async () => {
    const [conversation, first] = await Promise.all([
      fetchMine<getOrgConversationResponse>(getGetOrgConversationUrl(ctx.orgId, konusma)),
      fetchMine<listOrgConversationMessagesResponse>(
        getListOrgConversationMessagesUrl(ctx.orgId, konusma, { limit: MESSAGE_PAGE_SIZE }),
      ),
    ]);
    const surface: ConversationSurface = { kind: 'org', orgId: ctx.orgId };
    const view = await loadCompanyMessages(
      ctx,
      conversation.status === 'closed' ? 'closed' : 'open',
      <ConversationView
        surface={surface}
        initial={conversation}
        first={first}
        studentProfileHref={
          conversation.student_user_id
            ? ctx.paths.company.student(conversation.student_user_id)
            : undefined
        }
      />,
      konusma,
    );
    return (
      <main id="main">
        <PanelSayfa genis>{view}</PanelSayfa>
      </main>
    );
  });
}
