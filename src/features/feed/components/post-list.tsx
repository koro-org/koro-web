import { getTranslations } from 'next-intl/server';

import { EventTime } from '@/features/events/components/event-time';
import { RichText } from '@/features/events/components/rich-text';
import { toRichBlocks } from '@/features/events/rich-text';
import { ToggleAction } from '@/features/me/components/toggle-action';
import { ExternalLink } from '@/features/public/components/external-link';
import { labelOr } from '@/features/public/labels';
import { eventPath, orgPath } from '@/features/public/paths';
import { safeExternalUrl } from '@/features/public/text';
import { Link } from '@/i18n/navigation';
import type { EventOrgDTO, PostDTO } from '@/lib/api/generated/model';

/**
 * Akış gönderileri (`getFeed`, `listMySavedPosts`; stilsiz semantik HTML). Gövde Tiptap JSON'u kapalı ağaçla
 * (`toRichBlocks`) çizilir. Görseller kısa ömürlü imzalı adreslerdir ve CSP `img-src 'self'` dış adresi yüklemez:
 * yalnız alternatif metinleri listelenir (tasarımla birlikte görsel vekili gelecek). "Tanıtım" etiketi ticari içeriği
 * işaretler. Kaydet/beğen durumu Go'nun `viewer` alanından. Etkinlik paylaşımında etkinliği düzenleyen kuruluş Go'nun
 * özetinden (`EventRefDTO.org`, BE-133; başka kuruluşun etkinliği paylaşılabilir, Q-24); public sayfası varsa bağlantı.
 */
export async function PostList({ items }: { items: PostDTO[] }) {
  return (
    <ul>
      {items.map((post) => (
        <li key={post.post_id}>
          <Post post={post} />
        </li>
      ))}
    </ul>
  );
}

async function Post({ post }: { post: PostDTO }) {
  const t = await getTranslations('feed');
  const types = await getTranslations('feed.opportunityTypes');
  const modes = await getTranslations('feed.workModes');
  const authorPath = orgPath(post.author.kind, post.author.slug);
  const titleId = `post-${post.post_id}`;
  const body = toRichBlocks(post.body_json);
  const opportunity = post.opportunity;
  const applyUrl = safeExternalUrl(opportunity?.external_url);
  return (
    <article aria-labelledby={titleId}>
      <header>
        <h2 id={titleId}>{post.title || post.author.name}</h2>
        <p>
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
        {post.commercial_label ? <p>{t('commercial')}</p> : null}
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
        <p>
          {t('eventShare')}:{' '}
          <Link href={eventPath(post.event.event_id, post.event.slug)}>{post.event.title}</Link> ·{' '}
          <EventTime value={post.event.starts_at} />
          {post.event.org ? <EventOrganizer org={post.event.org} /> : null}
        </p>
      ) : null}
      {opportunity ? (
        <dl>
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
        </dl>
      ) : null}
      <footer>
        <p>{t('likes', { count: post.like_count })}</p>
        <ul>
          <li>
            <ToggleAction
              on={{ kind: 'like', postId: post.post_id }}
              off={{ kind: 'unlike', postId: post.post_id }}
              initial={post.viewer?.liked}
              labels={{
                turnOn: t('like'),
                turnOff: t('unlike'),
                onStatus: t('liked'),
                offStatus: t('unliked'),
              }}
            />
          </li>
          <li>
            <ToggleAction
              on={{ kind: 'save', postId: post.post_id }}
              off={{ kind: 'unsave', postId: post.post_id }}
              initial={post.viewer?.saved}
              labels={{
                turnOn: t('save'),
                turnOff: t('unsave'),
                onStatus: t('saved'),
                offStatus: t('unsaved'),
              }}
            />
          </li>
        </ul>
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
