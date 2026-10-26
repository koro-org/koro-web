import { getTranslations } from 'next-intl/server';

import { EventTime } from '@/features/events/components/event-time';
import { Link } from '@/i18n/navigation';
import type { PostManageDTO } from '@/lib/api/generated/model';
import { orgPanelPaths, type PanelKind } from '@/lib/routes';

import { postActions } from '../post-status';
import { PostRowActions } from './post-row-actions';

/**
 * Org'un gönderileri (`listOrgPostsManage`; taslak, incelemede, gizlenen ve kaldırılan dahil, en yeni önce; WEB-011).
 * Satırda tür, durum, kitle, ticari etiket, tarih ve sayılar (beğeni/kaydetme sayısı; kimin beğendiği hiç yok);
 * moderasyon gerekçesi Go'nun kodudur. İstemci bileşenine yalnız eylem için gereken alanlar gider.
 */
export async function ManagedPostList({
  orgId,
  kind,
  items,
}: {
  orgId: string;
  kind: PanelKind;
  items: PostManageDTO[];
}) {
  const t = await getTranslations('postsManage');
  const paths = orgPanelPaths(kind, orgId);
  if (items.length === 0) return <p>{t('list.empty')}</p>;
  return (
    <ul>
      {items.map((post) => {
        const titleId = `post-${post.post_id}`;
        const actions = postActions(post);
        return (
          <li key={post.post_id}>
            <article aria-labelledby={titleId}>
              <h2 id={titleId}>{post.title || t(`form.kinds.${post.kind}`)}</h2>
              <dl>
                <dt>{t('list.kind')}</dt>
                <dd>{t(`form.kinds.${post.kind}`)}</dd>
                <dt>{t('list.status')}</dt>
                <dd>{t(`statuses.${post.status}`)}</dd>
                <dt>{t('list.audience')}</dt>
                <dd>
                  {t(`audienceKinds.${post.audience_kind}`)}
                  {post.audience_kind === 'segment' && post.audience_size_estimate !== undefined
                    ? ` · ${t('list.audienceSize', { count: post.audience_size_estimate })}`
                    : null}
                </dd>
                {post.commercial_label ? (
                  <>
                    <dt>{t('list.label')}</dt>
                    <dd>{t('list.commercial')}</dd>
                  </>
                ) : null}
                <dt>{t('list.created')}</dt>
                <dd>
                  <EventTime value={post.created_at} />
                </dd>
                {post.published_at ? (
                  <>
                    <dt>{t('list.publishedAt')}</dt>
                    <dd>
                      <EventTime value={post.published_at} />
                      {post.edited_at ? ` · ${t('list.edited')}` : null}
                    </dd>
                  </>
                ) : null}
                {post.reason_code ? (
                  <>
                    <dt>{t('list.moderation')}</dt>
                    <dd>
                      <code>{post.reason_code}</code>
                    </dd>
                  </>
                ) : null}
                <dt>{t('list.counts')}</dt>
                <dd>{t('list.countsValue', { likes: post.like_count, saves: post.save_count })}</dd>
              </dl>
              {actions.edit ? (
                <p>
                  <Link href={paths.post(post.post_id)}>{t('list.open')}</Link>
                </p>
              ) : null}
              <PostRowActions
                orgId={orgId}
                kind={kind}
                post={{
                  post_id: post.post_id,
                  status: post.status,
                  audience_kind: post.audience_kind,
                  commercial_flag: post.commercial_flag,
                  title: post.title,
                }}
              />
            </article>
          </li>
        );
      })}
    </ul>
  );
}
