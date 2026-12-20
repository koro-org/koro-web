'use client';

import { useFormatter, useTranslations } from 'next-intl';
import { useState } from 'react';

import { LoadMore } from '@/components/load-more';
import { Badge, statusBadgeVariant } from '@/components/ui/badge';
import { CardList, CardListItem } from '@/components/ui/card-list';
import { DescriptionList } from '@/components/ui/description-list';
import { EmptyState } from '@/components/ui/empty-state';
import { RichText } from '@/features/events/components/rich-text';
import { toRichBlocks } from '@/features/events/rich-text';
import { Link, useRouter } from '@/i18n/navigation';
import { adminListReviewQueue } from '@/lib/api/generated/endpoints/feed/feed';
import type { PostManageDTO, PostManageList } from '@/lib/api/generated/model';
import { useCursorPages } from '@/lib/api/cursor-pages';
import { ADMIN_PATHS } from '@/lib/routes';

import { useEnumLabel } from '../../components/use-enum-label';
import { ADMIN_PAGE_SIZE } from '../../list';
import { ModeratePostForm } from './moderation-forms';
import { PostMediaList } from './post-media';

/**
 * Ön onay kuyruğu (`adminListReviewQueue`; 03 §5.7 `feed.review_queue.list`: moderatör + pad): yeni ya da kısıtlı
 * org'ların onay bekleyen gönderileri, en eskisi önce. Her gönderide yazar org (yönetim sayfasına bağlantı), tür,
 * kitle, ticari işaret, metin ve görseller (alternatif metin + Go'nun ≤ 5 dk'lık imzalı adresi yeni sekmede; görsel
 * sayfaya gömülmez) ve karar formu. Karardan sonra liste sunucuda yeniden okunur.
 */
export function ReviewQueue({ first }: { first: PostManageList }) {
  const t = useTranslations('admin.moderation.queue');
  const router = useRouter();
  const statuses = useTranslations('postsManage.statuses');
  const common = useTranslations('admin.common');
  const [notice, setNotice] = useState<PostManageDTO['status']>();
  const pages = useCursorPages<PostManageDTO>(first, (cursor) =>
    adminListReviewQueue({ limit: ADMIN_PAGE_SIZE, cursor }),
  );
  return (
    <>
      <p role="status" className="text-sm font-medium text-success">
        {notice ? (
          <>
            {t('decided')}{' '}
            <Badge variant={statusBadgeVariant(notice)}>
              {statuses.has(notice) ? statuses(notice) : common('unknownStatus')}
            </Badge>
          </>
        ) : null}
      </p>
      {pages.items.length === 0 ? <EmptyState title={t('empty')} /> : null}
      <CardList>
        {pages.items.map((post) => (
          <CardListItem key={post.post_id}>
            <QueuedPost
              post={post}
              onDone={(status) => {
                setNotice(status);
                router.refresh();
              }}
            />
          </CardListItem>
        ))}
      </CardList>
      <LoadMore pages={pages} />
    </>
  );
}

function QueuedPost({
  post,
  onDone,
}: {
  post: PostManageDTO;
  onDone: (status: PostManageDTO['status']) => void;
}) {
  const t = useTranslations('admin.moderation.queue');
  const label = useEnumLabel();
  const format = useFormatter();
  const titleId = `post-${post.post_id}`;
  const blocks = toRichBlocks(post.body_json);
  return (
    <article aria-labelledby={titleId}>
      <h2 id={titleId}>{post.title || t('untitled')}</h2>
      <DescriptionList>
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
      </DescriptionList>
      {blocks.length > 0 ? <RichText blocks={blocks} /> : null}
      {post.media.length > 0 ? <PostMediaList label={t('media')} media={post.media} /> : null}
      <ModeratePostForm
        id={`moderate-${post.post_id}`}
        postId={post.post_id}
        status={post.status}
        onDone={(result) => onDone(result.status)}
      />
    </article>
  );
}
