import {
  closeMyConversation,
  closeOrgConversation,
  getMyConversation,
  getOrgConversation,
  listMyConversationMessages,
  listMyConversations,
  listOrgConversationMessages,
  listOrgConversations,
  markMyConversationRead,
  markOrgConversationRead,
  muteMyConversation,
  muteOrgConversation,
  reportMyConversationMessage,
  reportOrgConversationMessage,
  sendMyConversationMessage,
  sendOrgConversationMessage,
  unmuteMyConversation,
  unmuteOrgConversation,
} from '@/lib/api/generated/endpoints/messaging/messaging';
import { reportOutcome } from '@/features/feed/report';
import type {
  ListMyConversationsParams,
  ReportReasonBody,
  SendMessageBody,
} from '@/lib/api/generated/model';
import { okData } from '@/lib/api/http';
import { NO_STORE } from '@/lib/download';
import { conversationPath, orgPanelPaths } from '@/lib/routes';

/**
 * Konuşmanın iki yüzeyi (BE-162): öğrenci `/me/conversations…`, şirket `/orgs/{org_id}/conversations…` (işe alım +
 * yönetici; yönetici MFA'lı oturum ister). Aynı servis, aynı DTO'lar. Yüzey sunucu sayfasından istemci bileşenine
 * **serileştirilebilir** değer olarak geçer; istekler tarayıcıda Orval'ın ham fonksiyonlarıyla (sorgu önbelleği yok,
 * okumalar `no-store`: mesaj metni kişisel veridir).
 */
export type ConversationSurface = { kind: 'me' } | { kind: 'org'; orgId: string };

export const ME_SURFACE: ConversationSurface = { kind: 'me' };

/** Yüzeyin kendi tarafı (mesajın `sender_side`'ıyla karşılaştırılır: şikâyet yalnız karşı tarafın mesajına). */
export function ownSide(surface: ConversationSurface): 'student' | 'company' {
  return surface.kind === 'me' ? 'student' : 'company';
}

export function conversationHref(surface: ConversationSurface, conversationId: string): string {
  return surface.kind === 'me'
    ? conversationPath(conversationId)
    : orgPanelPaths('company', surface.orgId).company.conversation(conversationId);
}

type Options = { headers?: Record<string, string> };

/**
 * Yüzeyin istekleri (2xx dışı `ApiError` fırlatır; başarı gövdesi `okData` ile). Mesaj şikâyeti (BE-162b) yeni
 * şikâyette `created`, aynı mesaja açık şikâyetin varsa (200) `existing` döndürür.
 */
export function conversationApi(surface: ConversationSurface) {
  if (surface.kind === 'me') {
    return {
      list: async (params: ListMyConversationsParams) =>
        okData(await listMyConversations(params, NO_STORE)),
      get: async (id: string) => okData(await getMyConversation(id, NO_STORE)),
      messages: async (id: string, params: { limit: number; cursor?: string }) =>
        okData(await listMyConversationMessages(id, params, NO_STORE)),
      send: async (id: string, body: SendMessageBody, options: Options) =>
        okData(await sendMyConversationMessage(id, body, options)),
      markRead: async (id: string, messageId: string) =>
        okData(await markMyConversationRead(id, { message_id: messageId })),
      close: async (id: string) => okData(await closeMyConversation(id)),
      setMuted: async (id: string, muted: boolean) =>
        okData(await (muted ? muteMyConversation(id) : unmuteMyConversation(id))),
      report: async (id: string, messageId: string, body: ReportReasonBody, options: Options) =>
        reportOutcome(await reportMyConversationMessage(id, messageId, body, options)),
    };
  }
  const { orgId } = surface;
  return {
    list: async (params: ListMyConversationsParams) =>
      okData(await listOrgConversations(orgId, params, NO_STORE)),
    get: async (id: string) => okData(await getOrgConversation(orgId, id, NO_STORE)),
    messages: async (id: string, params: { limit: number; cursor?: string }) =>
      okData(await listOrgConversationMessages(orgId, id, params, NO_STORE)),
    send: async (id: string, body: SendMessageBody, options: Options) =>
      okData(await sendOrgConversationMessage(orgId, id, body, options)),
    markRead: async (id: string, messageId: string) =>
      okData(await markOrgConversationRead(orgId, id, { message_id: messageId })),
    close: async (id: string) => okData(await closeOrgConversation(orgId, id)),
    setMuted: async (id: string, muted: boolean) =>
      okData(await (muted ? muteOrgConversation(orgId, id) : unmuteOrgConversation(orgId, id))),
    report: async (id: string, messageId: string, body: ReportReasonBody, options: Options) =>
      reportOutcome(await reportOrgConversationMessage(orgId, id, messageId, body, options)),
  };
}

export type ConversationApi = ReturnType<typeof conversationApi>;
