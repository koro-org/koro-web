import { z } from 'zod';

import type { DurumTonu } from '@/components/koro/panel/panel-p2';
import { UNSAFE_INPUT } from '@/features/conversations/model';
import {
  type ClubInquiryDTO,
  ListSentClubInquiriesStatusGroup,
  type OrgPublicDTO,
  type PipelineInquiryDTO,
} from '@/lib/api/generated/model';
import {
  CreateClubInquiryBody,
  createClubInquiryBodyMessageMax,
  createClubInquiryBodyMessageMin,
  createClubInquiryBodySubjectMax,
  createClubInquiryBodySubjectMin,
  respondClubInquiryBodyMessageMax,
} from '@/lib/api/generated/zod/messaging/messaging.zod';

/**
 * Kurumlar arası iş birliği talepleri (WEB-189; BE-289). Saf: durum tonları, "yer dolu" ve "yanıt bekliyor" kuralları,
 * form şemaları. İki taraf birbirini yalnız kurum adıyla görür; hiçbir yanıtta kişi yoktur. Yetki, yazma hakkı
 * (`can_send`), kalan mesaj ve süreler Go'nun.
 */
export type InquirySide = 'company' | 'host';
export type InquiryStatus = ClubInquiryDTO['status'];
/** Durumu belirleyen alanlar: bitmiş yazışma `accepted` kalır, `ended_at` ayırır (BE-292). */
export type InquiryState = Pick<ClubInquiryDTO, 'status' | 'ended_at'>;

/** Liste süzgeci (`status_group`): açık, yanıt bekleyen, kapalı. */
export type InquiryGroup = ListSentClubInquiriesStatusGroup;
export const INQUIRY_GROUPS = Object.values(ListSentClubInquiriesStatusGroup);

/** Bir sayfadaki talep ve mesaj sayısı. */
export const INQUIRY_PAGE_SIZE = 25;
export const INQUIRY_MESSAGE_PAGE_SIZE = 30;

export const INQUIRY_TOPICS = CreateClubInquiryBody.shape.topic.options;

/** Durum çipinin tonu; aynı durum iki tarafta farklı iş demektir ("Gönderildi" / "Yeni"). */
export const INQUIRY_TONE: Record<InquirySide, Record<InquiryStatus, DurumTonu>> = {
  company: {
    sent: 'notr',
    seen: 'vurgu',
    accepted: 'basari',
    declined: 'hata',
    withdrawn: 'notr',
    expired: 'notr',
  },
  host: {
    sent: 'vurgu',
    seen: 'uyari',
    accepted: 'basari',
    declined: 'notr',
    withdrawn: 'notr',
    expired: 'notr',
  },
};

/** Yanıt bekleyen talep: kulüp yanıtlayabilir, şirket geri çekebilir. */
export const isWaiting = (status: InquiryStatus) => status === 'sent' || status === 'seen';

/** Süren yazışma: kabul edilmiş ve iki taraftan biri bitirmemiş. */
export const isOngoing = ({ status, ended_at }: InquiryState) => status === 'accepted' && !ended_at;

/** Açık talep (süren yazışma dahil): aynı etkinlik ya da kurum için ikincisi açılmaz (Go 409). */
export const isActive = (inquiry: InquiryState) => isWaiting(inquiry.status) || isOngoing(inquiry);

/** Takip kaydında "Yanıt geldi" (BE-292): kurum yanıtladı ya da okunmamış mesajı var. */
export const hasAnswer = (inquiry: Pick<PipelineInquiryDTO, 'status' | 'unread_count'>) =>
  inquiry.status === 'accepted' || inquiry.status === 'declined' || inquiry.unread_count > 0;

/** Yazılabilen kurum türleri (etkinliği düzenleyen kulüp ya da üniversite). */
export const isInquiryHost = (kind: string): kind is 'club' | 'university' =>
  kind === 'club' || kind === 'university';

/** Okuyanın karşısındaki kurum. */
export const counterpart = (
  inquiry: Pick<ClubInquiryDTO, 'company' | 'host'>,
  side: InquirySide,
) => (side === 'company' ? inquiry.host : inquiry.company);

/**
 * Bir etkinliğin (ya da etkinliksiz yazılan kurumun) gösterilecek talebi: açık olan, yoksa en son hareketli. Liste
 * kuruma göre okunduysa etkinlikli talepler ayrı konudur, sayılmaz.
 */
export function currentInquiry(
  items: readonly ClubInquiryDTO[],
  { withoutEvent = false }: { withoutEvent?: boolean } = {},
): ClubInquiryDTO | undefined {
  const own = withoutEvent ? items.filter((i) => !i.event) : items;
  return own.find(isActive) ?? own[0];
}

/**
 * Şirketin yazabilme ipucu (Go yine denetler: `orgs.org_not_verified`, `orgs.org_suspended`; `event`: etkinlik yayında
 * değil, `messaging.inquiry_event_not_open`).
 */
export type InquiryAccess = 'ready' | 'pending' | 'suspended' | 'event';

export function inquiryAccess(status: OrgPublicDTO['status']): InquiryAccess {
  if (status === 'active') return 'ready';
  return status === 'suspended' ? 'suspended' : 'pending';
}

/** Kırpılmış düz metin: sınırlar boşluklar atıldıktan sonra sayılır, kontrol ve yön karakteri yok (Go da reddeder). */
const plainText = (min: number, max: number) =>
  z
    .string()
    .trim()
    .min(min)
    .max(max)
    .refine((text) => !UNSAFE_INPUT.test(text), {
      message: 'conversations.composer.unsafeCharacters',
    });

/** Talep formu; sınırlar sözleşmeden (konu 3–120, mesaj 10–2000). */
export const inquiryFormSchema = z.object({
  topic: CreateClubInquiryBody.shape.topic,
  subject: plainText(createClubInquiryBodySubjectMin, createClubInquiryBodySubjectMax),
  message: plainText(createClubInquiryBodyMessageMin, createClubInquiryBodyMessageMax),
});

/** Yanıtla giden isteğe bağlı mesaj; boş (ya da yalnız boşluk) alan gönderilmez. */
export const answerFormSchema = z.object({
  message: plainText(0, respondClubInquiryBodyMessageMax).transform((text) => text || undefined),
});
