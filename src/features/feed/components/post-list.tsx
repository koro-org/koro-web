import { getTranslations } from 'next-intl/server';
import type { ReactNode } from 'react';

import { Badge } from '@/components/ui/badge';
import { CardList, CardListItem } from '@/components/ui/card-list';
import { DescriptionList } from '@/components/ui/description-list';
import { EventTime } from '@/features/events/components/event-time';
import { RichText } from '@/features/events/components/rich-text';
import { toRichBlocks } from '@/features/events/rich-text';
import { ExternalLink } from '@/features/public/components/external-link';
import { labelOr } from '@/features/public/labels';
import { eventPath, orgPath, postPath } from '@/features/public/paths';
import { safeExternalUrl } from '@/features/public/text';
import { Link } from '@/i18n/navigation';
import type { EventOrgDTO, PostDTO } from '@/lib/api/generated/model';

import { postTitle } from '../seo';
import { type PostHideMode, PostReaderActions } from './post-reader-actions';

/**
 * Akış gönderileri (`getFeed`, `listMySavedPosts`, `listMyHiddenPosts`; stilsiz semantik HTML). Gövde Tiptap JSON'u kapalı ağaçla
 * (`toRichBlocks`) çizilir. Görseller kısa ömürlü imzalı adreslerdir ve CSP `img-src 'self'` dış adresi yüklemez:
 * yalnız alternatif metinleri listelenir (tasarımla birlikte görsel vekili gelecek). "Tanıtım" etiketi ticari içeriği
 * işaretler. Kaydet/beğen durumu Go'nun `viewer` alanından. Etkinlik paylaşımında etkinliği düzenleyen kuruluş Go'nun
 * özetinden (`EventRefDTO.org`, BE-133; başka kuruluşun etkinliği paylaşılabilir, Q-24); public sayfası varsa bağlantı.
 *
 * WEB-035: başlık gönderi sayfasına bağlanır; okur eylemleri (beğen, kaydet, gizle, şikâyet et) yalnız Go `viewer`
 * döndürdüyse (oturumlu okur ipucu). `hide="refresh"`: akışta "gizle" kartı akıştan düşürür (kaydedilenlerde yok); `hide="undo"`: gizlediklerimde geri al
 * (WEB-038).
 */
export async function PostList({
  items,
  hide,
}: {
  items: PostDTO[];
  hide?: Exclude<PostHideMode, 'status'>;
}) {
  return (
    <CardList>
      {items.map((post) => (
        <CardListItem key={post.post_id}>
          <PostArticle
            post={post}
            link
            actions={
              post.viewer ? (
                <PostReaderActions postId={post.post_id} viewer={post.viewer} hide={hide} />
              ) : null
            }
          />
        </CardListItem>
      ))}
    </CardList>
  );
}

/**
 * Tek gönderinin gövdesi (akış kartı, gönderi sayfası ve "Senin için" fırsat kartı ortak). `headingLevel` 1: gönderi
 * sayfası; 4: panelin öneri bölümü. `actions`: okur eylemleri yuvası (akışta satır içi, public sayfada önbellek dışı
 * oturum deliği). `badges`: başlık altındaki ek rozetler (öneri gerekçesi, WEB-084).
 */
export async function PostArticle({
  post,
  headingLevel = 2,
  link = false,
  actions,
  badges,
}: {
  post: PostDTO;
  headingLevel?: 1 | 2 | 3 | 4;
  /** Başlık gönderi sayfasına bağlanır (liste kartı). */
  link?: boolean;
  actions?: ReactNode;
  badges?: ReactNode;
}) {
  const t = await getTranslations('feed');
  const types = await getTranslations('feed.opportunityTypes');
  const modes = await getTranslations('feed.workModes');
  const authorPath = orgPath(post.author.kind, post.author.slug);
  const titleId = `post-${post.post_id}`;
  const Heading = `h${headingLevel}` as const;
  const body = toRichBlocks(post.body_json);
  const opportunity = post.opportunity;
  const applyUrl = safeExternalUrl(opportunity?.external_url);
  return (
    <article aria-labelledby={titleId} className="flex min-w-0 flex-col gap-2">
      <header className="flex flex-col gap-1">
        <Heading id={titleId} className={headingLevel === 1 ? undefined : 'my-0 text-lg'}>
          {link ? <Link href={postPath(post.post_id)}>{postTitle(post)}</Link> : postTitle(post)}
        </Heading>
        <p className="text-sm text-muted-foreground">
          {authorPath ? <Link href={authorPath}>{post.author.name}</Link> : post.author.name}
          {post.author.verified ? ` · ${t('verified')}` : null}
          {post.published_at ? (
            <>
              {' · '}
              <EventTime value={post.published_at} />
            </>
          ) : null}
          {post.edited_at ? ` · ${t('edited')}` : null}
        </p>
        {post.commercial_label ? <Badge variant="outline">{t('commercial')}</Badge> : null}
        {badges}
      </header>
      {body.length > 0 ? <RichText blocks={body} /> : null}
      {post.media.length > 0 ? (
        <ul aria-label={t('media')}>
          {post.media.map((m) => (
            <li key={m.file_id}>{m.alt_text || t('imageWithoutAlt')}</li>
          ))}
        </ul>
      ) : null}
      {post.event ? (
        <p className="rounded-md bg-muted px-3 py-2 text-sm">
          {t('eventShare')}:{' '}
          <Link href={eventPath(post.event.event_id, post.event.slug)}>{post.event.title}</Link> ·{' '}
          <EventTime value={post.event.starts_at} />
          {post.event.org ? <EventOrganizer org={post.event.org} /> : null}
        </p>
      ) : null}
      {opportunity ? (
        <DescriptionList>
          <dt>{t('opportunityType')}</dt>
          <dd>{labelOr(types, opportunity.type)}</dd>
          {opportunity.work_mode ? (
            <>
              <dt>{t('workMode')}</dt>
              <dd>{labelOr(modes, opportunity.work_mode)}</dd>
            </>
          ) : null}
          {opportunity.city ? (
            <>
              <dt>{t('city')}</dt>
              <dd>{opportunity.city}</dd>
            </>
          ) : null}
          {opportunity.deadline ? (
            <>
              <dt>{t('deadline')}</dt>
              <dd>
                <time dateTime={opportunity.deadline}>{opportunity.deadline}</time>
              </dd>
            </>
          ) : null}
          <dt>{t('applyVia')}</dt>
          <dd>
            {opportunity.apply_via === 'external_url' && applyUrl ? (
              <ExternalLink href={applyUrl}>{t('applyExternal')}</ExternalLink>
            ) : (
              t('applyContact')
            )}
          </dd>
        </DescriptionList>
      ) : null}
      <footer className="flex flex-col gap-1 border-t pt-2">
        <p className="text-sm text-muted-foreground">{t('likes', { count: post.like_count })}</p>
        {actions}
      </footer>
    </article>
  );
}

async function EventOrganizer({ org }: { org: EventOrgDTO }) {
  const t = await getTranslations('feed');
  const path = orgPath(org.kind, org.slug);
  return (
    <>
      {' · '}
      {t('eventOrganizer')}: {path ? <Link href={path}>{org.name}</Link> : org.name}
    </>
  );
}
