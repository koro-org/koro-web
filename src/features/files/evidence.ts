import type { OrgUploadPurpose, SelfUploadPurpose, UploadPurpose } from './upload';

/**
 * Mali/hukuki kanıt dosyasının durumu (BE-154, T-393): kayıt DTO'larının `*_file_state` alanı (`clean`/`pending`/
 * `rejected`; Go `files.StateValues`). Dosya kayda bağlı kalır; yüklemeden sonra virüslü ya da işlenemez bulunursa
 * `rejected` olur, indirilemez (409) ve ilk yükleyebilen rol onu "replace" ucuyla yeniler (409 `files.not_rejected`:
 * yalnız reddedilmiş dosya yenilenir). `pending`: henüz taranmadı (indirme 409 `files.not_clean`).
 */
export type EvidenceFileState = 'clean' | 'pending' | 'rejected';

/**
 * Durum alanı ve yenileme ucu web'e bağlanmış kanıt türleri (yükleme amacı): BE-154 (`payout_receipt`,
 * `delivery_evidence`) ve BE-154b (havale dekontu + doğrudan ödeme kanıtı `transfer_receipt`, iade ve havale iadesi
 * dekontu `refund_receipt`, iade talebi kanıtı, banka hesabı kanıtı, hukuki taraf belgesi, fatura PDF'i; WEB-042).
 * Yeni tür = buraya ve `evidence.<tür>` metinlerine ekleme; bileşenler (`EvidenceFile`, `EvidenceStateNote`,
 * `ReplaceEvidence`) türden bağımsızdır. Bir tür birden çok yuvada kullanılırsa metinleri ikisini de kapsar.
 */
export const EVIDENCE_PURPOSES = [
  'payout_receipt',
  'delivery_evidence',
  'transfer_receipt',
  'refund_receipt',
  'refund_request_evidence',
  'bank_account_evidence',
  'party_document',
  'invoice_pdf',
] as const satisfies readonly UploadPurpose[];

export type EvidencePurpose = (typeof EVIDENCE_PURPOSES)[number];

/** Yenileme yüklemesinin hedefi: org dosyası (`org_id: required`) org kimliğiyle, kişinin kendi dosyası kimliksiz. */
export type EvidenceUploadTarget =
  | { purpose: Extract<EvidencePurpose, SelfUploadPurpose>; orgId?: undefined }
  | { purpose: Extract<EvidencePurpose, OrgUploadPurpose>; orgId: string };

/**
 * Okur, kaydın tarafı olduğu için dosyayı indiremiyor mu (BE-258 `*_downloadable`). Go'nun `false`'u dosya durumundan da
 * gelir (taranmamış, reddedilmiş); kişiye ait ret yalnız dosya temizken okunur. Alan yoksa (dosya yok) not yok.
 */
export function refusedAsParty(
  state: EvidenceFileState | undefined,
  downloadable: boolean | undefined,
): boolean {
  return state === 'clean' && downloadable === false;
}

/** Ekranda ne gösterilir: indirme düğmesi, tarama notu ya da ret rozeti. */
export type EvidenceDisplay = 'download' | 'pending' | 'rejected';

/**
 * Alan yoksa (BE-154 öncesi yanıt) indirme açık kalır: karar yine Go'nun (taranmamış/reddedilmiş dosyada 409).
 */
export function evidenceDisplay(state: EvidenceFileState | undefined): EvidenceDisplay {
  return state === 'pending' || state === 'rejected' ? state : 'download';
}
