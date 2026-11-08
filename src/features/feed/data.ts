import 'server-only';

import { cacheLife, cacheTag } from 'next/cache';

import { fetchPublic, LIST_MISSING } from '@/features/public/fetch';
import { getGetPostUrl, getListPostsUrl } from '@/lib/api/generated/endpoints/feed/feed';
import type { PostDTO, PostList } from '@/lib/api/generated/model';
import { orgTag, postPageTags, postTag } from '@/lib/cache-tags';

import type { PostKind } from './kinds';

/**
 * Gönderi okuması (WEB-035, önbellek WEB-040). Anonim okumalar cookie'siz (`fetchPublic`) ve "use cache"li: Go
 * yalnız kuruluş sayfalarının public, ticari olmayan gönderilerini döndürür; takipçilere, hedefli ve tanıtım
 * gönderileri anonim okumaya hiç gelmez, okura özel alan (`viewer`) da yok. Okurun beğeni/kaydet durumu ayrı,
 * önbelleksiz çağrıda (`viewer.ts`, `loadViewerPost`; kimlikli okuma "use cache"li dosyada olamaz). Go gönderi değişince (yayın, düzenleme, silme, moderasyon kaldırması)
 * `post:<id>` + yayınlayan kuruluşun etiketini gönderir (BE-149, `cache-tags.ts`). Moderasyonun kaldırdığı gönderi
 * hızla düşmeli: etikete ek olarak ömür kısa (`cacheLife('minutes')`), webhook kaybolsa da kopya en geç
 * dakikalar içinde tazelenir.
 */

/**
 * Anonim gönderi okuması (`getPost`); görünmeyen ya da olmayan gönderi `null`. Etiketler `postPageTags(id, yazar)`;
 * `null` da `post:<id>` taşır: taslak yayınlanınca (Go `post:<id>` gönderir) 404 kopyası düşer. Önbellek anahtarı
 * gönderi kimliği, metadata ile sayfa aynı girdiyi okur.
 */
export async function loadPublicPost(postId: string): Promise<PostDTO | null> {
  'use cache';
  cacheLife('minutes');
  const post = await fetchPublic<PostDTO>(getGetPostUrl(postId));
  cacheTag(...(post ? postPageTags(post.post_id, post.author) : [postTag(postId)]));
  return post;
}

export type PostPage = { items: PostDTO[]; nextCursor?: string };

/**
 * Kuruluş sayfasının gönderileri (`listPosts?org_id`, cookie'siz): yalnız public, ticari olmayan yayımlanmış
 * gönderiler. Geçersiz/bayat imleç (400/422) ya da görünmeyen org `null`. Etiket kuruluşunki (`club:`/`company:`):
 * Go gönderi olaylarında yayınlayan kuruluşun etiketini de gönderir; public sayfası olmayan türde yalnız kısa ömür.
 * `kinds` (WEB-084, BE-191): tür süzgeci; bağımsız değişken olduğu için önbellek anahtarına girer, çağıran kanonik
 * kümeyi verir (`kindsOf`: aynı küme aynı anahtar). Etiket değişmez: kuruluşun etiketi bütün süzgeçli kopyaları düşürür.
 */
export async function loadOrgPosts(
  org: { orgId: string; kind: string; slug: string },
  { cursor, limit, kinds }: { cursor?: string; limit?: number; kinds?: PostKind[] } = {},
): Promise<PostPage | null> {
  'use cache';
  cacheLife('minutes');
  const tag = orgTag(org.kind, org.slug);
  if (tag) cacheTag(tag);
  const page = await fetchPublic<PostList>(
    getListPostsUrl({ org_id: org.orgId, cursor, limit, kind: kinds }),
    {
      missing: LIST_MISSING,
    },
  );
  if (!page) return null;
  return { items: page.items, nextCursor: page.next_cursor || undefined };
}
