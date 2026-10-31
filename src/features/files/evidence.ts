import type { OrgUploadPurpose, SelfUploadPurpose, UploadPurpose } from './upload';

/**
 * Mali/hukuki kanıt dosyasının durumu (BE-154, T-393): kayıt DTO'larının `*_file_state` alanı (`clean`/`pending`/
 * `rejected`; Go `files.StateValues`). Dosya kayda bağlı kalır; yüklemeden sonra virüslü ya da işlenemez bulunursa
 * `rejected` olur, indirilemez (409) ve ilk yükleyebilen rol onu "replace" ucuyla yeniler (409 `files.not_rejected`:
 * yalnız reddedilmiş dosya yenilenir). `pending`: henüz taranmadı (indirme 409 `files.not_clean`).
 */
export type EvidenceFileState = 'clean' | 'pending' | 'rejected';

/**
 * Durum alanı ve yenileme ucu web'e bağlanmış kanıt türleri (yükleme amacı). BE-154b kalan türleri getirir
 * (`transfer_receipt`, `refund_receipt`, `refund_request_evidence`, `bank_account_evidence`, `party_document`,
 * `invoice_pdf`): türü buraya ve `evidence.<tür>` metinlerine eklemek yeter; bileşenler (`EvidenceFile`,
 * `EvidenceStateNote`, `ReplaceEvidence`) türden bağımsızdır.
 */
export const EVIDENCE_PURPOSES = [
  'payout_receipt',
  'delivery_evidence',
] as const satisfies readonly UploadPurpose[];

export type EvidencePurpose = (typeof EVIDENCE_PURPOSES)[number];

/** Yenileme yüklemesinin hedefi: org dosyası (`org_id: required`) org kimliğiyle, kişinin kendi dosyası kimliksiz. */
export type EvidenceUploadTarget =
  | { purpose: Extract<EvidencePurpose, SelfUploadPurpose>; orgId?: undefined }
  | { purpose: Extract<EvidencePurpose, OrgUploadPurpose>; orgId: string };

/** Ekranda ne gösterilir: indirme düğmesi, tarama notu ya da ret rozeti. */
export type EvidenceDisplay = 'download' | 'pending' | 'rejected';

/**
 * Alan yoksa (BE-154 öncesi yanıt) indirme açık kalır: karar yine Go'nun (taranmamış/reddedilmiş dosyada 409).
 */
export function evidenceDisplay(state: EvidenceFileState | undefined): EvidenceDisplay {
  return state === 'pending' || state === 'rejected' ? state : 'download';
}
