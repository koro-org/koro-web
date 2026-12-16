import { notFound } from 'next/navigation';

import { PostArticle } from '@/features/feed/components/post-list';
import { FollowAuthor, PostBackLink } from '@/features/feed/components/post-page-parts';
import { PostReaderActions } from '@/features/feed/components/post-reader-actions';
import { SAYFA_GENISLIGI } from '@/features/me/components/site-page';
import { appTitle } from '@/features/me/metadata';
import { fetchMine } from '@/features/me/server/fetch';
import { initLocale } from '@/i18n/server';
import { type getPostResponse, getGetPostUrl } from '@/lib/api/generated/endpoints/feed/feed';
import { isUuid } from '@/lib/ids';

type Props = { params: Promise<{ locale: string; gonderi: string }> };

export const generateMetadata = appTitle('post');

/**
 * Oturumlu gönderi görünümü (WEB-035): anonim okumada görünmeyen gönderiler (takipçilere, hedefli, tanıtım; yazan
 * kuruluşun yazarına taslak/incelemedeki). Public gönderi sayfası oturum cookie'si görünce buraya yönlendirir. Okuma
 * **oturumla ve önbelleksiz** (`fetchMine`); görünürlük kararı Go'da (görmeye yetkisi yoksa ya da gönderi yoksa
 * 404). `noindex` (`(app)` düzeni), yapılandırılmış veri yok. Sessize alma ya da gizleme yalnız akışı süzer: bağlantı
 * gönderiyi yine açar (Go). Gönderi yayımlanmamışsa (yazarın taslağı) okur eylemi yok.
 */
export default async function Page({ params }: Props) {
  await initLocale(params);
  const { gonderi } = await params;
  if (!isUuid(gonderi)) notFound();
  const post = await fetchMine<getPostResponse>(getGetPostUrl(gonderi), { missing: [404] });
  if (!post) notFound();
  return (
    <main id="main" className={SAYFA_GENISLIGI.form}>
      <PostBackLink />
      <PostArticle
        post={post}
        headingLevel={1}
        actions={
          post.viewer && post.published_at ? (
            <PostReaderActions
              postId={post.post_id}
              viewer={post.viewer}
              hide="status"
              likeCount={post.like_count}
            />
          ) : null
        }
      />
      {post.published_at ? (
        <FollowAuthor orgId={post.author.org_id} name={post.author.name} />
      ) : null}
    </main>
  );
}
