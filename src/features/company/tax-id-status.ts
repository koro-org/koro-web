import type { CompanyPublicDTO } from '@/lib/api/generated/model';

/**
 * Şirketin vergi kimliği incelemesinin panelde görünen hâli (BE-206, BE-208; WEB-091; saf, birim testli). Alanlar
 * yalnız şirketin editörlerine (owner, company_admin) ve platform yöneticisine gelir; işe alımcı ve dışarıdan okuyan
 * görmez. Durum Go'nun; web yalnız hangi bandın çizileceğini seçer:
 *
 * - `review`: üye yeni vergi kimliği girdi, karar bekleniyor (`tax_id_review_requested_at`); şirket `active` kalır.
 * - `rejected`: yönetim reddetti ve şirketi askıya aldı (`tax_id_rejected_at` + gerekçe); yalnız `suspended` iken.
 *   Yeniden etkinleştirme, başka kimlikle düzeltme ya da kapanış alanları siler (Go).
 *
 * Durum koşulu savunmadır: Go alanları başka durumda göndermez; gelirse band yanlış şey söylemesin.
 */
export type CompanyTaxIdState =
  { kind: 'review'; since: string } | { kind: 'rejected'; at: string; reason?: string };

type TaxIdFields = Pick<
  CompanyPublicDTO,
  'tax_id_review_requested_at' | 'tax_id_rejected_at' | 'tax_id_rejection_reason'
>;

export function companyTaxIdState(
  status: string,
  company: TaxIdFields | undefined,
): CompanyTaxIdState | undefined {
  if (!company) return undefined;
  if (status === 'suspended' && company.tax_id_rejected_at) {
    const reason = company.tax_id_rejection_reason?.trim();
    return { kind: 'rejected', at: company.tax_id_rejected_at, ...(reason ? { reason } : {}) };
  }
  if (status === 'active' && company.tax_id_review_requested_at) {
    return { kind: 'review', since: company.tax_id_review_requested_at };
  }
  return undefined;
}
