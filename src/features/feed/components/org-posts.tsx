import { getTranslations } from 'next-intl/server';

import { buttonVariants } from '@/components/ui/button';
import { CardList, CardListItem } from '@/components/ui/card-list';
import { EmptyState } from '@/components/ui/empty-state';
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
    <CardList>
      {items.map((post) => {
        const excerpt = postExcerpt(post, 200);
        return (
          <CardListItem key={post.post_id}>
            <article aria-labelledby={`post-${post.post_id}`} className="flex flex-col gap-1">
              <Heading id={`post-${post.post_id}`} className="my-0 text-lg">
                {/* Öteki kart başlıkları gibi koyu ve çizgisiz; üzerine gelince çizgi. */}
                <Link
                  href={postPath(post.post_id)}
                  className="text-foreground no-underline hover:underline"
                >
                  {postTitle(post)}
                </Link>
              </Heading>
              {post.published_at || post.edited_at ? (
                <p className="text-sm text-muted-foreground">
                  {post.published_at ? <EventTime value={post.published_at} /> : null}
                  {post.published_at && post.edited_at ? ' · ' : null}
                  {post.edited_at ? t('edited') : null}
                </p>
              ) : null}
              {excerpt ? <p className="text-sm">{excerpt}</p> : null}
            </article>
          </CardListItem>
        );
      })}
    </CardList>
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
    <section aria-labelledby="org-posts" className="mb-6">
      <h2 id="org-posts">{t('title')}</h2>
      {items.length > 0 ? (
        <PostSummaryList items={items} headingLevel={3} />
      ) : (
        <EmptyState title={t('empty')} />
      )}
      {hasMore && allPath ? (
        <Link href={allPath} className={buttonVariants({ variant: 'outline' })}>
          {t('all')}
        </Link>
      ) : null}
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
