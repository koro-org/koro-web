import 'server-only';

import { unstable_rethrow } from 'next/navigation';

import { fetchMine } from '@/features/me/server/fetch';
import { loadStudentProfile } from '@/features/profile/server/load';
import {
  getListMyRecommendationsUrl,
  type listMyRecommendationsResponse,
} from '@/lib/api/generated/endpoints/recommend/recommend';
import { serverEnv } from '@/lib/env';
import { ApiError } from '@/lib/api/server';

import { type RecommendationsView, toRecommendationsView } from '../view';

/** Liste başına öğe (etkinlik ve kulüp ayrı ayrı; BE-174 web notu). */
export const RECOMMENDATION_LIMIT = 10;

/**
 * "Senin için" okuması (`listMyRecommendations`; panelin ikincil okuması). Kişisel veridir: `fetchMine` (cookie,
 * `no-store`), "use cache" yok; önbellek sayfa ömrü kadar, kayıt/takip sonrası `router.refresh()` yeniden okur.
 * Yalnız doğrulanmış öğrenciye açık: Go 403 (ve başka her Go hatası) → `null`, bölüm gizlenir, panel düşmez.
 * 401 `fetchMine`'ın giriş yönlendirmesidir. İlgi alanı bağlantısı için profil (`getMyStudentProfile.interests`,
 * BE-204) aynı anda okunur; okunamazsa yalnız bağlantı düşer.
 */
export async function loadRecommendations(): Promise<RecommendationsView | null> {
  try {
    const [dto, interests] = await Promise.all([
      fetchMine<listMyRecommendationsResponse>(
        getListMyRecommendationsUrl({ limit: RECOMMENDATION_LIMIT }),
      ),
      loadInterests(),
    ]);
    return toRecommendationsView(dto, serverEnv().KORO_PUBLIC_MEDIA_ORIGIN, interests);
  } catch (error) {
    if (error instanceof ApiError) return null;
    throw error;
  }
}

/** Profilin ilgi alanları; okunamazsa (Go hatası, ağ) `null`: yalnız bağlantı düşer. 401 yönlendirmesi yeniden fırlar. */
async function loadInterests(): Promise<readonly string[] | null> {
  try {
    return (await loadStudentProfile())?.interests ?? null;
  } catch (error) {
    unstable_rethrow(error);
    return null;
  }
}
