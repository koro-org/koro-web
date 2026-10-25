import { z } from 'zod';

import type { NoticeDTO, RespondContactRequestBody } from '@/lib/api/generated/model';
import { RespondMyContactRequestBody } from '@/lib/api/generated/zod/messaging/messaging.zod';
import { FormMessageError } from '@/lib/forms/problem-fields';

/** İletişim bilgisi paylaşımının rıza amacı (Go `consent.PurposeContactInfoShare`). */
export const CONTACT_SHARE_PURPOSE = 'contact_info_share';

/** Yanıt formu: karar (Orval şeması) + "e-postamı da paylaş" kutusu (yalnız kabulde anlamlı). */
export const respondFormSchema = z.object({
  decision: RespondMyContactRequestBody.shape.decision,
  share_contact: z.boolean(),
});

export type RespondFormValues = z.output<typeof respondFormSchema>;

export function contactShareNotice(notices: readonly NoticeDTO[]): NoticeDTO | undefined {
  return notices.find((n) => n.kind === 'consent_text' && n.purpose_code === CONTACT_SHARE_PURPOSE);
}

/**
 * Form → `respondMyContactRequest` gövdesi (saf; birim testli). Ret hiçbir şey paylaşmaz ve gerekçe istemez. Kabulde
 * e-posta paylaşımı seçildiyse gösterilen rıza metninin kanıtı eklenir; metin yüklenemediyse gönderim durur
 * (kanıtsız paylaşımı Go 422 `consent.proof_required` ile reddederdi).
 */
export function respondBody(
  values: RespondFormValues,
  notice: NoticeDTO | undefined,
): RespondContactRequestBody {
  if (values.decision === 'declined') return { decision: 'declined' };
  if (!values.share_contact) return { decision: 'accepted', share_contact: false };
  if (!notice) throw new FormMessageError('messages.respond.noticeMissing');
  return {
    decision: 'accepted',
    share_contact: true,
    consent: {
      contact_info_share: {
        notice_version_id: notice.notice_version_id,
        text_sha256: notice.body_sha256,
      },
    },
  };
}
