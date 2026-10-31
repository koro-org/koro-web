import { getTranslations } from 'next-intl/server';
import { notFound } from 'next/navigation';

import { ME_SURFACE } from '@/features/conversations/api';
import { ConversationView } from '@/features/conversations/components/conversation-view';
import { MESSAGE_PAGE_SIZE } from '@/features/conversations/model';
import { OrgName } from '@/features/follows/components/org-name';
import { appTitle } from '@/features/me/metadata';
import { fetchMine } from '@/features/me/server/fetch';
import { Link } from '@/i18n/navigation';
import { initLocale } from '@/i18n/server';
import {
  getGetMyConversationUrl,
  getListMyConversationMessagesUrl,
  type getMyConversationResponse,
  type listMyConversationMessagesResponse,
} from '@/lib/api/generated/endpoints/messaging/messaging';
import { isUuid } from '@/lib/ids';
import { CONVERSATIONS_PATH } from '@/lib/routes';

type Props = { params: Promise<{ locale: string; conversationId: string }> };

export const generateMetadata = appTitle('conversation');

/**
 * Konuşma (WEB-047; `getMyConversation` + ilk mesaj sayfası, önbelleksiz). Bildirim bağlantısı
 * `/me/conversations/{conversation_id}` buraya gelir. Başka kullanıcının ya da bilinmeyen konuşma 404.
 */
export default async function Page({ params }: Props) {
  await initLocale(params);
  const { conversationId } = await params;
  if (!isUuid(conversationId)) notFound();
  const [conversation, first] = await Promise.all([
    fetchMine<getMyConversationResponse>(getGetMyConversationUrl(conversationId), {
      missing: [404],
    }),
    fetchMine<listMyConversationMessagesResponse>(
      getListMyConversationMessagesUrl(conversationId, { limit: MESSAGE_PAGE_SIZE }),
      { missing: [404] },
    ),
  ]);
  if (!conversation || !first) notFound();
  const t = await getTranslations('conversations.detail');
  return (
    <main id="main">
      <p>
        <Link href={CONVERSATIONS_PATH}>{t('back')}</Link>
      </p>
      <h1>{conversation.company ? <OrgName org={conversation.company} /> : t('titleFallback')}</h1>
      <ConversationView surface={ME_SURFACE} initial={conversation} first={first} />
    </main>
  );
}
