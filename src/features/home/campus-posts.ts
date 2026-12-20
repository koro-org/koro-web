import 'server-only';

import { type getFeedResponse, getGetFeedUrl } from '@/lib/api/generated/endpoints/feed/feed';
import type { PostDTO } from '@/lib/api/generated/model';
import { okData } from '@/lib/api/http';
import { ApiError, hasSessionCookie, serverFetch } from '@/lib/api/server';

/** Ana sayfanın "Kampüsten duyurular" bölümündeki en çok kart. */
export const HOME_POSTS_SIZE = 4;

/**
 * "Kampüsten duyurular" (koro-design v1.2 `koro-duyurular-seridi`; `getFeed` `tab=discover`, ilk 4 gönderi). Akış
 * okura özeldir (sessize alınan kuruluş, gizlenen gönderi, reşit olmayana ticari gönderi yok): yalnız oturum cookie'si
 * varken, `serverFetch` (no-store), "use cache" yok; kendi `<Suspense>` deliğinde ("Senin için" gibi). Anonim okura
 * kurumlar arası public uç olmadığından bölüm yok. Public sayfa yönlendirmez: Go'nun her hatası (401 dahil) ya da boş
 * akış `null`, bölüm çizilmez.
 */
export async function loadCampusPosts(): Promise<PostDTO[] | null> {
  if (!(await hasSessionCookie())) return null;
  try {
    const response = await serverFetch<getFeedResponse>(
      getGetFeedUrl({ tab: 'discover', limit: HOME_POSTS_SIZE }),
    );
    const items = okData(response).items.slice(0, HOME_POSTS_SIZE);
    return items.length > 0 ? items : null;
  } catch (error) {
    if (error instanceof ApiError) return null;
    throw error;
  }
}
