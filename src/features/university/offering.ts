import type { OfferingDTO } from '@/lib/api/generated/model';

/*
 * Üniversite onayı bekleyen teklifin durum yardımcıları (WEB-014; saf, birim testli). Tutar ve KDV oranı burada
 * çevrilmez: gösterim yalnız `lib/money.ts` (`formatMoney`, `formatRateBp`; kuruş basamak işlemiyle, kayan nokta yok;
 * WEB-016).
 */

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
