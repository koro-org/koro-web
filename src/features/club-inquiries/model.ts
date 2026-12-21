import { z } from 'zod';

import type { DurumTonu } from '@/components/koro/panel/panel-p2';
import { UNSAFE_INPUT } from '@/features/conversations/model';
import type { ClubInquiryDTO, OrgPublicDTO } from '@/lib/api/generated/model';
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

/** Açık talep (kabul edilmiş yazışma dahil): aynı etkinlik ya da kurum için ikincisi açılmaz (Go 409). */
export const isActive = (status: InquiryStatus) => isWaiting(status) || status === 'accepted';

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
  return own.find((i) => isActive(i.status)) ?? own[0];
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
