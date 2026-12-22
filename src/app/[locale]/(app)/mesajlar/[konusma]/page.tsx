import { getTranslations } from 'next-intl/server';
import { notFound } from 'next/navigation';

import { wholePage } from '@/components/shell/whole-page';
import { ME_SURFACE } from '@/features/conversations/api';
import { MESSAGE_PAGE_SIZE } from '@/features/conversations/model';
import { KoroDurum } from '@/features/me/components/site-page';
import { appTitle } from '@/features/me/metadata';
import { fetchMine } from '@/features/me/server/fetch';
import { ConversationHeader } from '@/features/messages/components/conversation-header';
import { StudentConversation } from '@/features/messages/components/student-conversation';
import { redirect } from '@/i18n/navigation';
import { initLocale } from '@/i18n/server';
import {
  getGetMyContactRequestUrl,
  getGetMyConversationUrl,
  getListMyConversationMessagesUrl,
  type getMyContactRequestResponse,
  type getMyConversationResponse,
  type listMyConversationMessagesResponse,
} from '@/lib/api/generated/endpoints/messaging/messaging';
import { isUuid } from '@/lib/ids';
import { contactRequestPath } from '@/lib/routes';

type Props = { params: Promise<{ locale: string; konusma: string }> };

export const generateMetadata = appTitle('conversation');

/**
 * Konuşma (koro-design B20 `konusma.html` acik/gonderildi/kapali hâlleri, WEB-111; `getMyConversation` + ilk mesaj
 * sayfası, önbelleksiz). Bildirim bağlantısı `/me/conversations/{conversation_id}` buraya gelir. Eski talep adresi
 * `/mesajlar/<talep>` (WEB-111 öncesi) burada konuşma olarak bulunmazsa talep olarak sorulur ve talebin yeni adresine
 * yönlenir; ikisi de yoksa 404 (başkasının konuşması da).
 */
async function Page({ params }: Props) {
  const locale = await initLocale(params);
  const { konusma } = await params;
  if (!isUuid(konusma)) notFound();
  const [conversation, first] = await Promise.all([
    fetchMine<getMyConversationResponse>(getGetMyConversationUrl(konusma), { missing: [404] }),
    fetchMine<listMyConversationMessagesResponse>(
      getListMyConversationMessagesUrl(konusma, { limit: MESSAGE_PAGE_SIZE }),
      { missing: [404] },
    ),
  ]);
  if (!conversation || !first) {
    const request = await fetchMine<getMyContactRequestResponse>(
      getGetMyContactRequestUrl(konusma),
      { missing: [404] },
    );
    if (request) return redirect({ href: contactRequestPath(konusma), locale });
    notFound();
  }
  const t = await getTranslations('messages');
  const open = conversation.status === 'open';
  return (
    <article>
      <ConversationHeader
        company={conversation.company?.name ?? t('detail.heading')}
        orgId={conversation.company?.org_id}
        subject={conversation.subject}
        status={
          <KoroDurum tur={open ? 'kayitli' : 'dolu'}>
            {t(`inbox.conversationStatuses.${conversation.status}`)}
          </KoroDurum>
        }
      />
      <StudentConversation initial={conversation} first={first} surface={ME_SURFACE} />
    </article>
  );
}

export default wholePage(Page);
