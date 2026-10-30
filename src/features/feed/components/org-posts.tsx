import { getTranslations } from 'next-intl/server';

import { EventTime } from '@/features/events/components/event-time';
import { orgPostsPath, postPath } from '@/features/public/paths';
import { Link } from '@/i18n/navigation';
import type { PostDTO } from '@/lib/api/generated/model';

import { loadOrgPosts } from '../data';
import { postExcerpt, postTitle } from '../seo';

/** Kuruluş sayfasında gösterilen duyuru sayısı; fazlası kuruluşun duyuru listesinde. */
export const ORG_PAGE_POSTS = 5;

/**
 * Kuruluş sayfasındaki duyuru özetleri (WEB-035; `listPosts`, cookie'siz: yalnız public, ticari olmayan gönderiler).
 * Kartta başlık (gönderi sayfasına bağlantı), yayın zamanı ve gövdenin kısa özeti; okur eylemleri gönderi sayfasında.
 */
export async function PostSummaryList({
  items,
  headingLevel,
}: {
  items: PostDTO[];
  headingLevel: 2 | 3;
}) {
  const t = await getTranslations('feed');
  const Heading = headingLevel === 2 ? 'h2' : 'h3';
  return (
    <ul>
      {items.map((post) => {
        const excerpt = postExcerpt(post, 200);
        return (
          <li key={post.post_id}>
            <article aria-labelledby={`post-${post.post_id}`}>
              <Heading id={`post-${post.post_id}`}>
                <Link href={postPath(post.post_id)}>{postTitle(post)}</Link>
              </Heading>
              {post.published_at || post.edited_at ? (
                <p>
                  {post.published_at ? <EventTime value={post.published_at} /> : null}
                  {post.edited_at ? ` · ${t('edited')}` : null}
                </p>
              ) : null}
              {excerpt ? <p>{excerpt}</p> : null}
            </article>
          </li>
        );
      })}
    </ul>
  );
}

/**
 * Kulüp/şirket sayfasının "Duyurular" bölümü: ilk sayfa; devamı varsa kuruluşun duyuru listesine bağlantı
 * (`orgPostsPath`, imleçli sayfalama orada).
 */
export async function OrgPostsSection({
  items,
  hasMore,
  allPath,
}: {
  items: PostDTO[];
  hasMore: boolean;
  allPath?: string;
}) {
  const t = await getTranslations('feed.orgPosts');
  return (
    <section aria-labelledby="org-posts">
      <h2 id="org-posts">{t('title')}</h2>
      {items.length > 0 ? <PostSummaryList items={items} headingLevel={3} /> : <p>{t('empty')}</p>}
      {hasMore && allPath ? <Link href={allPath}>{t('all')}</Link> : null}
    </section>
  );
}

/** Kuruluş sayfasının duyuru bölümü: ilk `ORG_PAGE_POSTS` gönderiyi cookie'siz, kuruluş etiketiyle önbellekli okur (`loadOrgPosts`). */
export async function OrgPagePosts({
  org,
}: {
  org: { orgId: string; kind: string; slug: string };
}) {
  const page = await loadOrgPosts(org, { limit: ORG_PAGE_POSTS });
  return (
    <OrgPostsSection
      items={page?.items ?? []}
      hasMore={Boolean(page?.nextCursor)}
      allPath={orgPostsPath(org.kind, org.slug)}
    />
  );
}
