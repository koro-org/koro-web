import { getFormatter, getTimeZone, getTranslations } from 'next-intl/server';

import { fetchMine } from '@/features/me/server/fetch';
import {
  getListMyContactRequestsUrl,
  getListMyConversationsUrl,
  type listMyContactRequestsResponse,
  type listMyConversationsResponse,
} from '@/lib/api/generated/endpoints/messaging/messaging';
import { contactRequestPath, conversationPath } from '@/lib/routes';

import { buildInbox } from '../inbox';
import { InboxView } from './inbox-view';

/** Gelen kutusunun okuma sınırı (sözleşmenin en çoğu): iki listenin ilk sayfası tek kutuda birleşir. */
export const INBOX_LIMIT = 100;

/**
 * Mesajlar gelen kutusu (koro-design B20, WEB-111): talepler + konuşmalar önbelleksiz okunur (`fetchMine`, kişisel
 * veri), satır metinleri burada biçimlenir, sekmeler ve seçili satır istemcide (`InboxView`). Her iki listenin en
 * yeni 100 kaydı (daha eskisi bu kutuda yok; ticket notu).
 */
export async function Inbox() {
  const [t, format, timeZone, requests, conversations] = await Promise.all([
    getTranslations('messages'),
    getFormatter(),
    getTimeZone(),
    fetchMine<listMyContactRequestsResponse>(getListMyContactRequestsUrl({ limit: INBOX_LIMIT })),
    fetchMine<listMyConversationsResponse>(getListMyConversationsUrl({ limit: INBOX_LIMIT })),
  ]);
  const day = (iso: string) =>
    format.dateTime(new Date(iso), { day: 'numeric', month: 'long', timeZone });
  const when = (iso: string) =>
    format.relativeTime(new Date(iso), { now: new Date(), style: 'narrow' });
  const inbox = buildInbox(
    requests.items,
    conversations.items,
    {
      requestStatus: (status) => t(`statuses.${status}`),
      conversationStatus: (status) => t(`inbox.conversationStatuses.${status}`),
      replyBy: (iso) => t('inbox.replyBy', { date: day(iso) }),
      declined: t('inbox.declinedDetail'),
      closedAt: (iso) => t('inbox.closedAt', { date: day(iso) }),
      openNoMessages: t('inbox.openNoMessages'),
      lastMessage: (text, mine, iso) =>
        mine
          ? t('inbox.lastMine', { text, when: when(iso) })
          : t('inbox.last', { text, when: when(iso) }),
    },
    { request: contactRequestPath, conversation: conversationPath },
  );
  return <InboxView pending={inbox.pending} all={inbox.all} />;
}
