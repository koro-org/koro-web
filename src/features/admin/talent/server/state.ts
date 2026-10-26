import 'server-only';

import { fetchMine } from '@/features/me/server/fetch';
import {
  getGetTalentConfigUrl,
  type getTalentConfigResponse,
} from '@/lib/api/generated/endpoints/talent/talent';
import { ApiError } from '@/lib/api/server';

/**
 * Talent denetçi uçları açık mı (WEB-018). Go'nun belgelenmiş sırası (03 §5.12): bayrak kapalı → 404, yetki yok →
 * 403, gerekçe başlığı yok → 422. Sayfa başında **gerekçesiz** `getTalentConfig` çağrılır: veri okunmaz, denetim
 * satırı yazılmaz (gerekçe denetiminden önce durur); 404 → `closed`, 422 → `open`, 403 → sayfanın `guardAdminPage`'i
 * (`AdminForbidden`, MFA adımı dahil). Asıl okumalar yalnız gerekçeyle, tarayıcıdan. BE önerisi: bayrağı söyleyen
 * yan etkisiz bir durum ucu (ya da `getMe` ipucu); o gelince bu yoklama kalkar.
 */
export type TalentApiState = 'open' | 'closed';

export async function talentApiState(): Promise<TalentApiState> {
  try {
    const config = await fetchMine<getTalentConfigResponse>(getGetTalentConfigUrl(), {
      missing: [404],
    });
    return config === null ? 'closed' : 'open';
  } catch (error) {
    if (error instanceof ApiError && error.status === 422) return 'open';
    throw error;
  }
}
