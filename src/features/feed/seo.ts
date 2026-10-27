import { richPlainText, toRichBlocks } from '@/features/events/rich-text';
import { summarize } from '@/features/public/text';
import type { PostDTO } from '@/lib/api/generated/model';

/** Gönderinin görünen başlığı: başlığı yoksa (görsel/metin gönderisi) yazan kuruluşun adı. */
export function postTitle(post: Pick<PostDTO, 'title' | 'author'>): string {
  return post.title || post.author.name;
}

/** Meta açıklama ve liste özeti: gövdenin düz metni (Tiptap JSON'u kapalı ağaçla okunur). */
export function postExcerpt(post: Pick<PostDTO, 'body_json'>, max = 160): string | undefined {
  return summarize(richPlainText(toRichBlocks(post.body_json)), max);
}

/**
 * schema.org `SocialMediaPosting`: yalnız anonim okumada görünen (public, ticari olmayan) gönderi sayfasında. Görsel
 * yok (Go'nun görsel adresleri ≤ 5 dk imzalıdır); yazan kuruluşun public sayfası varsa adresi.
 */
export function postJsonLd(post: PostDTO, url: string, authorUrl?: string): object {
  return {
    '@context': 'https://schema.org',
    '@type': 'SocialMediaPosting',
    headline: postTitle(post),
    url,
    description: postExcerpt(post),
    ...(post.published_at ? { datePublished: post.published_at } : {}),
    ...(post.edited_at ? { dateModified: post.edited_at } : {}),
    author: { '@type': 'Organization', name: post.author.name, url: authorUrl },
  };
}
