import 'server-only';

import { fetchMine } from '@/features/me/server/fetch';
import {
  getGetTalentStatusUrl,
  type getTalentStatusResponse,
} from '@/lib/api/generated/endpoints/talent/talent';

/**
 * Talent denetçi uçları açık mı (WEB-018, WEB-021). Sayfa başında Go'nun yan etkisiz durum ucu (`getTalentStatus`,
 * BE-129): bayrak kapalıyken de cevap verir, gerekçe istemez, denetim satırı yazmaz. 403 (talent denetçisi değil, MFA
 * adımı dahil) → sayfanın `guardAdminPage`'i (`AdminForbidden`). Asıl okumalar yalnız gerekçeyle, tarayıcıdan.
 */
export type TalentApiState = 'open' | 'closed';

export async function talentApiState(): Promise<TalentApiState> {
  const status = await fetchMine<getTalentStatusResponse>(getGetTalentStatusUrl());
  return status.auditor_api_enabled ? 'open' : 'closed';
}
