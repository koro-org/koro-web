'use client';

import { useFormatter, useTranslations } from 'next-intl';
import { useState } from 'react';

import { LoadMore } from '@/components/load-more';
import { RichText } from '@/features/events/components/rich-text';
import { toRichBlocks } from '@/features/events/rich-text';
import { ExternalLink } from '@/features/public/components/external-link';
import { Link, useRouter } from '@/i18n/navigation';
import { adminListReviewQueue } from '@/lib/api/generated/endpoints/feed/feed';
import type { PostManageDTO, PostManageList } from '@/lib/api/generated/model';
import { useCursorPages } from '@/lib/api/cursor-pages';
import { isDownloadUrl } from '@/lib/download';
import { ADMIN_PATHS } from '@/lib/routes';

import { useEnumLabel } from '../../components/use-enum-label';
import { ADMIN_PAGE_SIZE } from '../../list';
import { ModeratePostForm } from './moderation-forms';

/**
 * Ön onay kuyruğu (`adminListReviewQueue`; 03 §5.7 `feed.review_queue.list`: moderatör + pad): yeni ya da kısıtlı
 * org'ların onay bekleyen gönderileri, en eskisi önce. Her gönderide yazar org (yönetim sayfasına bağlantı), tür,
 * kitle, ticari işaret, metin ve görseller (alternatif metin + Go'nun ≤ 5 dk'lık imzalı adresi yeni sekmede; görsel
 * sayfaya gömülmez) ve karar formu. Karardan sonra liste sunucuda yeniden okunur.
 */
export function ReviewQueue({ first }: { first: PostManageList }) {
  const t = useTranslations('admin.moderation.queue');
  const router = useRouter();
  const [notice, setNotice] = useState<string>();
  const pages = useCursorPages<PostManageDTO>(first, (cursor) =>
    adminListReviewQueue({ limit: ADMIN_PAGE_SIZE, cursor }),
  );
  return (
    <>
      <p role="status">{notice}</p>
      {pages.items.length === 0 ? <p>{t('empty')}</p> : null}
      <ul>
        {pages.items.map((post) => (
          <li key={post.post_id}>
            <QueuedPost
              post={post}
              onDone={(status) => {
                setNotice(t('decided', { status }));
                router.refresh();
              }}
            />
          </li>
        ))}
      </ul>
      <LoadMore pages={pages} />
    </>
  );
}

function QueuedPost({ post, onDone }: { post: PostManageDTO; onDone: (status: string) => void }) {
  const t = useTranslations('admin.moderation.queue');
  const label = useEnumLabel();
  const format = useFormatter();
  const titleId = `post-${post.post_id}`;
  const blocks = toRichBlocks(post.body_json);
  return (
    <article aria-labelledby={titleId}>
      <h2 id={titleId}>{post.title || t('untitled')}</h2>
      <dl>
        <dt>{t('author')}</dt>
        <dd>
          <Link href={ADMIN_PATHS.org(post.author.org_id)}>{post.author.name}</Link>
        </dd>
        <dt>{t('kind')}</dt>
        <dd>{label('postsManage.form.kinds', post.kind)}</dd>
        <dt>{t('audience')}</dt>
        <dd>{label('admin.moderation.audiences', post.audience_kind)}</dd>
        <dt>{t('createdAt')}</dt>
        <dd>
          <time dateTime={post.created_at}>
            {format.dateTime(new Date(post.created_at), {
              dateStyle: 'medium',
              timeStyle: 'short',
            })}
          </time>
        </dd>
        {post.commercial_flag ? (
          <>
            <dt>{t('commercial')}</dt>
            <dd>{t('yes')}</dd>
          </>
        ) : null}
      </dl>
      {blocks.length > 0 ? <RichText blocks={blocks} /> : null}
      {post.media.length > 0 ? (
        <ul aria-label={t('media')}>
          {post.media.map((m, i) => (
            <li key={m.file_id}>
              {m.alt_text || t('noAlt', { n: i + 1 })}
              {m.url && isDownloadUrl(m.url) ? (
                <>
                  {' · '}
                  <ExternalLink href={m.url}>{t('openMedia', { n: i + 1 })}</ExternalLink>
                </>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}
      <ModeratePostForm
        id={`moderate-${post.post_id}`}
        postId={post.post_id}
        status={post.status}
        onDone={(result) => onDone(label('postsManage.statuses', result.status))}
      />
    </article>
  );
}
