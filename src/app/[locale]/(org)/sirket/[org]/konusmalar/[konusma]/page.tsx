import { getTranslations } from 'next-intl/server';
import { notFound } from 'next/navigation';

import { PanelSayfa } from '@/components/koro/panel/panel-p2';
import { companyTitle } from '@/features/company/metadata';
import type { ConversationSurface } from '@/features/conversations/api';
import { loadCompanyMessages } from '@/features/conversations/components/company-messages';
import { ConversationView } from '@/features/conversations/components/conversation-view';
import { MESSAGE_PAGE_SIZE, studentName } from '@/features/conversations/model';
import { fetchMine } from '@/features/me/server/fetch';
import { openOrgPage, type OrgRouteParams } from '@/features/org/server/context';
import { guardOrgPage } from '@/features/org/server/guard';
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
 * `mesajlar.html` bölünmüş görünüm): solda konuşma listesi (bu konuşma seçili, durumunun sekmesi), sağda konuşma
 * başlığı (öğrenci adı Go'nun `student_name`'i, yoksa "Öğrenci konuşması") ve `ConversationView` (mesajlar, yazma
 * kutusu, kapat/sessize al, şikâyet). Bildirim bağlantısı `/orgs/{org_id}/conversations/{conversation_id}` buraya
 * gelir. Öğrenci düzey 3 profiline yalnız Go'nun `student_user_id`'siyle bağlanır. Başka şirketin konuşması 404 (Go).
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
    const view = await loadCompanyMessages(
      ctx,
      conversation.status === 'closed' ? 'closed' : 'open',
      <section
        aria-labelledby="konusma-ad"
        className="flex min-w-0 flex-col gap-4 rounded-2xl px-5 py-5 ring-1 ring-border ring-inset lg:px-6"
      >
        <h2 id="konusma-ad" dir="auto" className="m-0 panel-baslik-2">
          {studentName(conversation) ?? t('studentTitle')}
        </h2>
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
      </section>,
      konusma,
    );
    return (
      <main id="main">
        <PanelSayfa genis>{view}</PanelSayfa>
      </main>
    );
  });
}
