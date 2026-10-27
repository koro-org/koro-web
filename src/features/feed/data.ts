import 'server-only';

import { cache } from 'react';

import { fetchPublic, LIST_MISSING } from '@/features/public/fetch';
import {
  type getPostResponse,
  getGetPostUrl,
  getListPostsUrl,
} from '@/lib/api/generated/endpoints/feed/feed';
import type { PostDTO, PostList, ViewerDTO } from '@/lib/api/generated/model';
import { okData } from '@/lib/api/http';
import { ApiError, serverFetch } from '@/lib/api/server';

/**
 * Gönderi okuması (WEB-035). **Önbellek yok** ("use cache" yok, cookie'siz okumada da): Go gönderi değişince web'e
 * yeniden doğrulama etiketi göndermez (`cache-tags.ts` yalnız org/etkinlik/sitemap) ve moderasyonun kaldırdığı ya da
 * gizlediği gönderi hemen 404 olmalı; önbellekteki kopya bunu geciktirirdi. Anonim okuma cookie'siz (`publicFetch`):
 * Go yalnız kuruluş sayfalarının public, ticari olmayan gönderilerini döndürür; takipçilere, hedefli ve tanıtım
 * gönderileri anonim sayfaya hiç gelmez.
 */

/** Anonim gönderi okuması (`getPost`); görünmeyen ya da olmayan gönderi `null`. İstek başına bir okuma (metadata + sayfa). */
export const loadPublicPost = cache((postId: string): Promise<PostDTO | null> =>
  fetchPublic<PostDTO>(getGetPostUrl(postId)),
);

export type PostPage = { items: PostDTO[]; nextCursor?: string };

/**
 * Kuruluş sayfasının gönderileri (`listPosts?org_id`, cookie'siz): yalnız public, ticari olmayan yayımlanmış
 * gönderiler. Geçersiz/bayat imleç (400/422) ya da görünmeyen org `null`.
 */
export async function loadOrgPosts(
  orgId: string,
  { cursor, limit }: { cursor?: string; limit?: number } = {},
): Promise<PostPage | null> {
  const page = await fetchPublic<PostList>(getListPostsUrl({ org_id: orgId, cursor, limit }), {
    missing: LIST_MISSING,
  });
  if (!page) return null;
  return { items: page.items, nextCursor: page.next_cursor || undefined };
}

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
