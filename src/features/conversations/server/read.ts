import 'server-only';

import { fetchMine } from '@/features/me/server/fetch';
import {
  getListMyConversationsUrl,
  getListOrgConversationsUrl,
  type listMyConversationsResponse,
} from '@/lib/api/generated/endpoints/messaging/messaging';
import type { ConversationList } from '@/lib/api/generated/model';

import type { ConversationSurface } from '../api';
import { UNREAD_SCAN_LIMIT, unreadTotal } from '../model';

/**
 * Konuşmaların sunucu okumaları (WEB-047; `serverFetch`, önbelleksiz). Liste ucu iki yüzeyde aynı biçimdedir.
 * `missing`: okunamazsa (ör. rol değişti, 403) sayfa düşmez, bağlantı/sayaç gizlenir.
 */
function listUrl(
  surface: ConversationSurface,
  params: Parameters<typeof getListMyConversationsUrl>[0],
) {
  return surface.kind === 'me'
    ? getListMyConversationsUrl(params)
    : getListOrgConversationsUrl(surface.orgId, params);
}

async function scanOpen(surface: ConversationSurface): Promise<ConversationList | null> {
  return fetchMine<listMyConversationsResponse>(
    listUrl(surface, { status: 'open', limit: UNREAD_SCAN_LIMIT }),
    { missing: [403, 404] },
  );
}

/** Okunmamış sayacı: en yeni etkinlikli 100 açık konuşmanın Go `unread_count` toplamı (okunamazsa 0). */
export async function openUnreadTotal(surface: ConversationSurface): Promise<number> {
  const page = await scanOpen(surface);
  return page ? unreadTotal(page.items) : 0;
}

/**
 * Kabul edilen iletişim talebinin konuşması (BE-162 Web notu: talep DTO'sunda `conversation_id` yok, BE-162b; liste
 * öğesinin `contact_request_id`'siyle eşlenir). Kapanmış konuşma da aranır (talep kabul edilmiş, konuşma sonradan
 * kapanmış olabilir); son 100 konuşmada yoksa bağlantı gösterilmez.
 */
export async function conversationForRequest(
  surface: ConversationSurface,
  requestId: string,
): Promise<string | undefined> {
  const page = await fetchMine<listMyConversationsResponse>(
    listUrl(surface, { limit: UNREAD_SCAN_LIMIT }),
    { missing: [403, 404] },
  );
  return page?.items.find((c) => c.contact_request_id === requestId)?.conversation_id;
}
