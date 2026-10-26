import type { OfferingDTO } from '@/lib/api/generated/model';

/**
 * Üniversite onayı bekleyen teklifin gösterim hesabı (WEB-014; saf, birim testli). Tutarlar Go'da kuruştur
 * (`unit_price_amount` KDV hariç, `vat_rate_bp` baz puan); burada yalnız gösterim birimine çevrilir, fiyat ya da
 * komisyon hesaplanmaz (iş kuralı Go'da).
 */
export const kurusToMajor = (amount: number) => amount / 100;

/** Baz puan → yüzde (1800 → 18). */
export const basisPointsToPercent = (bp: number) => bp / 100;

/**
 * Üniversite onayından sonra ne olur: platform onayı da verilmişse teklif satışa çıkar, verilmemişse platform
 * incelemesi sürer (Go `DecideUniversityApproval`). Karar yanıtından sonraki durum iletisinin anahtarı.
 */
export type DecisionOutcome = 'onSale' | 'awaitingPlatform' | 'rejected';

export function decisionOutcome(
  offering: Pick<OfferingDTO, 'status' | 'approval'>,
): DecisionOutcome {
  if (offering.approval?.university_approval_status === 'rejected') return 'rejected';
  return offering.status === 'active' ? 'onSale' : 'awaitingPlatform';
}

/** Teklif platformca onaylandı mı (onay bekleyen teklifte `approval.approved_at`). */
export const platformApproved = (offering: Pick<OfferingDTO, 'approval'>) =>
  Boolean(offering.approval?.approved_at);
