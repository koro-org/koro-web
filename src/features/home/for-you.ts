import 'server-only';

import {
  getListMyRecommendationsUrl,
  type listMyRecommendationsResponse,
} from '@/lib/api/generated/endpoints/recommend/recommend';
import { okData } from '@/lib/api/http';
import { ApiError, hasSessionCookie, serverFetch } from '@/lib/api/server';
import { serverEnv } from '@/lib/env';
import { type RecommendedEventView, toRecommendationsView } from '@/features/recommendations/view';

/** Ana sayfanın "Senin için" şeridindeki en çok kart. */
export const HOME_FOR_YOU_SIZE = 4;

/**
 * Ana sayfanın "Senin için" okuması (koro-design S1 `koro-senin-icin`, öneri; `listMyRecommendations`). Kişisel veridir:
 * yalnız oturum cookie'si varken, `serverFetch` (no-store), "use cache" yok; sayfanın önbellekli gövdesine karışmaz
 * (kendi `<Suspense>` deliği). Public sayfa yönlendirmez: Go'nun her hatası (401 dahil) ya da öneriler kapalıysa
 * `null`, bölüm çizilmez.
 */
export async function loadHomeRecommendations(): Promise<RecommendedEventView[] | null> {
  if (!(await hasSessionCookie())) return null;
  try {
    const response = await serverFetch<listMyRecommendationsResponse>(
      getListMyRecommendationsUrl({ limit: HOME_FOR_YOU_SIZE }),
    );
    const view = toRecommendationsView(okData(response), serverEnv().KORO_PUBLIC_MEDIA_ORIGIN);
    return view.enabled && view.events.length > 0 ? view.events.slice(0, HOME_FOR_YOU_SIZE) : null;
  } catch (error) {
    if (error instanceof ApiError) return null;
    throw error;
  }
}
