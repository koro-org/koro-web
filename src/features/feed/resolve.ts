import 'server-only';

import { notFound } from 'next/navigation';

import { redirect } from '@/i18n/navigation';
import type { Locale } from '@/i18n/routing';
import type { PostDTO } from '@/lib/api/generated/model';
import { hasSessionCookie } from '@/lib/api/server';
import { isUuid } from '@/lib/ids';
import { signedInPostPath } from '@/lib/routes';

import { loadPublicPost } from './data';

/**
 * Public gönderi sayfasının ve `generateMetadata`'sının başı (WEB-035). Biçim dışı kimlik API'ye gitmeden 404.
 * Anonim okumada görünmeyen gönderi (taslak, kaldırılmış, takipçilere, hedefli, tanıtım ya da hiç yok: Go hepsini aynı
 * 404'le söyler) için oturum cookie'si varsa okur oturumlu, önbelleksiz görünüme (`(app)`, noindex) geçici
 * yönlendirilir; orada Go oturumla karar verir (görmeye yetkisi yoksa yine 404). Botlar cookie taşımaz: onlara gerçek
 * 404. Etkinlik sayfasının kalıbı (`requirePublicEvent`).
 */
export async function requirePublicPost(postId: string, locale: Locale): Promise<PostDTO> {
  if (!isUuid(postId)) notFound();
  const post = await loadPublicPost(postId);
  if (!post) {
    if (await hasSessionCookie()) redirect({ href: signedInPostPath(postId), locale });
    notFound();
  }
  return post;
}
