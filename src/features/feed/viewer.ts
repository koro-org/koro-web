import 'server-only';

import { type getPostResponse, getGetPostUrl } from '@/lib/api/generated/endpoints/feed/feed';
import type { ViewerDTO } from '@/lib/api/generated/model';
import { okData } from '@/lib/api/http';
import { ApiError, serverFetch } from '@/lib/api/server';

export type ViewerPost = { signedIn: false } | { signedIn: true; viewer?: ViewerDTO };

/**
 * Public gönderi sayfasındaki oturumlu okurun durumu (beğendi/kaydetti): `getPost` **oturumla ve önbelleksiz**
 * (`serverFetch`, `no-store`); yalnız `viewer` alınır, gövde anonim okumadan gelir. Oturum geçersizse (401) okur
 * anonimdir; başka hata eylemleri düşürmez (durum bilinmez, uçlar idempotent).
 */
export async function loadViewerPost(postId: string): Promise<ViewerPost> {
  try {
    const post = okData(await serverFetch<getPostResponse>(getGetPostUrl(postId)));
    return { signedIn: true, viewer: post.viewer };
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) return { signedIn: false };
    return { signedIn: true };
  }
}
