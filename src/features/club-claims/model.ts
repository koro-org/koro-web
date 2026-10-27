import type { ClubClaimDTO } from '@/lib/api/generated/model';

/**
 * Okurun bir kulübe son sahiplenme talebi (WEB-034). Go `listMyClubClaims`'i yeniden eskiye sıralar; ilk eşleşme en
 * yenisidir. Yalnız gösterim içindir: bekleyen talep kuralı Go'dadır (409 `directory.claim_pending`).
 */
export function latestClaimFor(
  claims: readonly ClubClaimDTO[],
  clubId: string,
): ClubClaimDTO | undefined {
  return claims.find((c) => c.club_id === clubId);
}
