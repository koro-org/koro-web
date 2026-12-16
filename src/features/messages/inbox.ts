import type { ContactRequestStudentDTO, ConversationDTO } from '@/lib/api/generated/model';

import { displayText } from '../conversations/model';

/**
 * Tek mesaj kutusu (koro-design B20 "Bekleyen · Tümü", WEB-111; saf, birim testli). İki Go varlığı tek listede:
 * yanıt bekleyen ya da sonuçlanmış iletişim talebi (`listMyContactRequests`) ve kabulün açtığı konuşma
 * (`listMyConversations`). Konuşması olan kabul edilmiş talep ayrı satır olmaz (konuşma onu temsil eder). "Bekleyen"
 * yalnız yanıt bekleyen talepler; "Tümü" hepsi, son etkinliğe göre (talepte yanıt ya da geliş, konuşmada son etkinlik).
 * Satır metinleri çağıranın biçimlendiricisiyle (tarih, çeviri); kişisel veri yalnız Go'nun gösterdiği alanlar.
 */
export type InboxTone = 'kayitli' | 'bekleme' | 'dolu';

export type InboxRow = {
  key: string;
  href: string;
  company: string;
  subject?: string;
  detail: string;
  status: { label: string; tone: InboxTone };
  unread: boolean;
  at: string;
};

export type InboxText = {
  /** Talep durumu etiketi (`messages.statuses.*`). */
  requestStatus: (status: ContactRequestStudentDTO['status']) => string;
  conversationStatus: (status: ConversationDTO['status']) => string;
  /** "Son yanıt: 15 Aralık" */
  replyBy: (iso: string) => string;
  /** "Gerekçe şirkete gitmedi" */
  declined: string;
  /** "Kapandı · 3 Kasım" */
  closedAt: (iso: string) => string;
  /** "Konuşma açık" (henüz mesaj yok) */
  openNoMessages: string;
  /** "Sen: …" ya da metin + " · " + zaman */
  lastMessage: (text: string, mine: boolean, iso: string) => string;
};

const REQUEST_TONE: Record<ContactRequestStudentDTO['status'], InboxTone> = {
  pending: 'bekleme',
  accepted: 'kayitli',
  declined: 'dolu',
  expired: 'dolu',
  withdrawn: 'dolu',
};

function requestRow(
  r: ContactRequestStudentDTO,
  text: InboxText,
  href: (id: string) => string,
): InboxRow {
  const detail =
    r.status === 'pending' || r.status === 'expired'
      ? text.replyBy(r.expires_at)
      : r.status === 'declined'
        ? text.declined
        : text.requestStatus(r.status);
  return {
    key: `talep-${r.request_id}`,
    href: href(r.request_id),
    company: r.company.name,
    subject: r.subject,
    detail,
    status: { label: text.requestStatus(r.status), tone: REQUEST_TONE[r.status] },
    unread: r.status === 'pending',
    at: r.responded_at ?? r.created_at,
  };
}

function conversationRow(
  c: ConversationDTO,
  text: InboxText,
  href: (id: string) => string,
): InboxRow {
  const open = c.status === 'open';
  const detail = !open
    ? text.closedAt(c.closed_at ?? c.last_activity_at)
    : c.last_message
      ? text.lastMessage(
          displayText(c.last_message.text),
          c.last_message.mine,
          c.last_message.created_at,
        )
      : text.openNoMessages;
  return {
    key: `konusma-${c.conversation_id}`,
    href: href(c.conversation_id),
    company: c.company?.name ?? '',
    subject: c.subject ? displayText(c.subject) : undefined,
    detail,
    status: { label: text.conversationStatus(c.status), tone: open ? 'kayitli' : 'dolu' },
    unread: c.unread_count > 0,
    at: c.last_activity_at,
  };
}

export function buildInbox(
  requests: readonly ContactRequestStudentDTO[],
  conversations: readonly ConversationDTO[],
  text: InboxText,
  paths: { request: (id: string) => string; conversation: (id: string) => string },
): { pending: InboxRow[]; all: InboxRow[] } {
  const pending = requests
    .filter((r) => r.status === 'pending')
    .map((r) => requestRow(r, text, paths.request));
  const settled = requests
    .filter((r) => r.status !== 'pending' && !(r.status === 'accepted' && r.conversation_id))
    .map((r) => requestRow(r, text, paths.request));
  const talks = conversations.map((c) => conversationRow(c, text, paths.conversation));
  const byRecent = (a: InboxRow, b: InboxRow) => Date.parse(b.at) - Date.parse(a.at);
  return {
    pending: [...pending].sort(byRecent),
    all: [...pending.sort(byRecent), ...[...talks, ...settled].sort(byRecent)],
  };
}
