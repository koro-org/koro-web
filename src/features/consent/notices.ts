import type {
  ListCurrentNoticesAudience,
  MeDTOSignupPersona,
  NoticeDTO,
} from '@/lib/api/generated/model';

/**
 * `listCurrentNotices` yanıtı üzerinde ortak seçimler (kayıt, izinler, gizlilik). Hangi metnin yürürlükte ve hangi
 * amacın şu an toplanabilir olduğuna Go karar verir (`collectable`); burada yalnız süzülür.
 */
export type ConsentNotice = NoticeDTO & { purpose_code: string };

/**
 * Şu an hesap için verilebilecek rızaların metinleri (`collectable: false` → kutu/düğme gösterilmez; BE-114).
 * `scope_type: 'registration'` amaçlar yalnız etkinlik kaydı formunda verilir (kayıtsız 422 `consent.scope_required`;
 * BE-123): kayıt sayfasında ve İzinlerim'de kutu/düğme almaz.
 */
export function collectableConsents(notices: readonly NoticeDTO[]): ConsentNotice[] {
  return notices.filter(
    (n): n is ConsentNotice =>
      n.kind === 'consent_text' &&
      n.collectable === true &&
      n.scope_type !== 'registration' &&
      !!n.purpose_code,
  );
}

/** Amacın yürürlükteki, toplanabilir rıza metni. */
export function consentNoticeFor(
  notices: readonly NoticeDTO[],
  purpose: string,
): ConsentNotice | undefined {
  return collectableConsents(notices).find((n) => n.purpose_code === purpose);
}

/** Rıza kanıtı: kullanıcının gördüğü metnin sürümü ve Go'nun verdiği özeti (`body_sha256`). */
export function consentProof(notice: NoticeDTO) {
  return { notice_version_id: notice.notice_version_id, text_sha256: notice.body_sha256 };
}

/** Hesabın kayıt kişiliği → metin kitlesi (platform hesabı ortak `all` metinlerini görür). */
export function noticeAudience(persona: MeDTOSignupPersona): ListCurrentNoticesAudience {
  return persona === 'platform' ? 'all' : persona;
}
