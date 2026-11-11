import { ApiError } from '@/lib/api/http';
import { FormMessageError } from '@/lib/forms/problem-fields';

/**
 * Vergi kimliği incelemesinin kararı (BE-206, BE-208; WEB-091): saf yardımcılar, birim testli.
 *
 * Taraf kuralı Go'da (BE-208): şirketin şu anki üyesi olan platform yöneticisi (her rol) o şirketin incelemesine karar
 * veremez, düz 403 `forbidden` (kanıttan ve ETag'den önce). Web oturumdaki üyeliklerden (`getMe.memberships`) yalnız
 * **ipucu** çıkarır: tarafsa karar düğmeleri yerine neden yazılır; 403 yine aynı metinle karşılanır.
 */
const KEYS = 'admin.orgs.actions.taxIdReview';

export const TAX_ID_DECISION_MESSAGES = {
  party: `${KEYS}.party`,
  stale: `${KEYS}.stale`,
  noReview: `${KEYS}.noReview`,
} as const;

/** Oturumdaki kişi bu org'un üyesi mi (ipucu; karar Go'da). */
export function isOrgMember(
  memberships: readonly { org_id: string }[] | undefined,
  orgId: string,
): boolean {
  return (memberships ?? []).some((m) => m.org_id === orgId);
}

/**
 * Onay/ret ucunun bu ekrana özgü hataları (Web notu): 403 `forbidden` = taraf; 412 = kimlik sen bakarken değişti (form
 * ayrıca `StaleNotice` gösterir); 409 `orgs.invalid_state` = bekleyen inceleme yok (karar verilmiş ya da org kapalı).
 * Kanıt (`identity.reauth_*`), MFA adımı, 428 ve gerekçe 422'si kendi koduyla ortak metne gider.
 */
export async function explainTaxIdDecision<R>(run: () => Promise<R>): Promise<R> {
  try {
    return await run();
  } catch (error) {
    if (error instanceof ApiError) {
      if (error.code === 'forbidden') throw new FormMessageError(TAX_ID_DECISION_MESSAGES.party);
      if (error.status === 412) throw new FormMessageError(TAX_ID_DECISION_MESSAGES.stale);
      if (error.status === 409 && error.code === 'orgs.invalid_state') {
        throw new FormMessageError(TAX_ID_DECISION_MESSAGES.noReview);
      }
    }
    throw error;
  }
}
