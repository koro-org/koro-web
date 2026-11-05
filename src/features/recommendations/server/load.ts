import 'server-only';

import { fetchMine } from '@/features/me/server/fetch';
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
 * 401 `fetchMine`'ın giriş yönlendirmesidir.
 */
export async function loadRecommendations(): Promise<RecommendationsView | null> {
  try {
    const dto = await fetchMine<listMyRecommendationsResponse>(
      getListMyRecommendationsUrl({ limit: RECOMMENDATION_LIMIT }),
    );
    return toRecommendationsView(dto, serverEnv().KORO_PUBLIC_MEDIA_ORIGIN);
  } catch (error) {
    if (error instanceof ApiError) return null;
    throw error;
  }
}
