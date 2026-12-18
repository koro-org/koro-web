import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { unstable_rethrow } from 'next/navigation';

import { EtkinlikKarti } from '@/components/koro/etkinlik-karti';
import { loadEvent } from '@/features/events/data';
import { PostArticle } from '@/features/feed/components/post-list';
import { PostBackLink, PublicFollowAuthor } from '@/features/feed/components/post-page-parts';
import { PostViewerActions } from '@/features/feed/components/post-viewer-actions';
import { requirePublicPost } from '@/features/feed/resolve';
import { postExcerpt, postJsonLd, postTitle } from '@/features/feed/seo';
import { SAYFA_GENISLIGI } from '@/features/me/components/site-page';
import { JsonLd } from '@/features/public/components/json-ld';
import { koroEventKart } from '@/features/public/event-cards';
import { orgPath, postPath } from '@/features/public/paths';
import { absoluteUrl, publicPageMetadata, siteUrl } from '@/features/public/seo';
import { initLocale } from '@/i18n/server';

type Props = { params: Promise<{ locale: string; gonderi: string }> };

/**
 * Public gönderi sayfası (WEB-035; `getPost`): bildirim ve e-postadaki `/posts/{post_id}` bağlantısının hedefi
 * (`app-links.ts`). Gövde cookie'siz anonim okumadır, yani yalnız kuruluş sayfalarının public, ticari olmayan
 * gönderileri burada çizilir; metadata ve yapılandırılmış veri de yalnız bunlarda. Okuma önbellekli
 * (`loadPublicPost`, WEB-040): `post:<id>` + kuruluş etiketi, Go gönderi değişince ya da moderasyon kaldırınca
 * geçersiz kılar (BE-149); okura özel veri önbelleğe girmez. Anonim
 * okumada görünmeyen gönderi oturum cookie'si varsa oturumlu görünüme yönlenir (`requirePublicPost`). Okur eylemleri
 * istek başına `<Suspense>` deliği (`PostViewerActions`). Gönderiler sitemap'e girmez (DECISIONS-LOG WEB-035).
 * Etkinlik paylaşımında etkinlik tam etkinlik kartıyla (`EtkinlikKarti`; koro-design#3 D8, WEB-125): kart verisi
 * etkinliğin kendi önbellekli public okumasından (`loadEvent`: yer, afiş); okunamazsa gönderinin küçük bağlantısı.
 */
async function resolve(params: Props['params']) {
  const locale = await initLocale(params);
  const { gonderi } = await params;
  return { locale, post: await requirePublicPost(gonderi, locale) };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, post } = await resolve(params);
  const t = await getTranslations({ locale });
  return publicPageMetadata({
    path: postPath(post.post_id),
    locale,
    title: postTitle(post),
    description:
      postExcerpt(post) ?? t('feed.postMetaDescription', { organization: post.author.name }),
    siteName: t('common.appName'),
  });
}

export default async function Page({ params }: Props) {
  const { locale, post } = await resolve(params);
  // Etkinlik okunamazsa (429, 5xx, ağ) gönderi yine açılır: kart yerine küçük bağlantı.
  const event = post.event
    ? await loadEvent(post.event.event_id).catch((err: unknown) => {
        unstable_rethrow(err);
        return null;
      })
    : null;
  const base = siteUrl();
  const path = postPath(post.post_id);
  const author = orgPath(post.author.kind, post.author.slug);
  return (
    <main id="main" className={SAYFA_GENISLIGI.form}>
      <PostBackLink />
      <JsonLd
        data={postJsonLd(
          post,
          absoluteUrl(path, locale, base),
          author ? absoluteUrl(author, locale, base) : undefined,
        )}
      />
      <PostArticle
        post={post}
        headingLevel={1}
        {...(event
          ? { eventCard: <EtkinlikKarti event={koroEventKart(event)} headingLevel={2} /> }
          : {})}
        actions={
          <PostViewerActions postId={post.post_id} returnPath={path} likeCount={post.like_count} />
        }
      />
      <PublicFollowAuthor orgId={post.author.org_id} name={post.author.name} returnPath={path} />
    </main>
  );
}
