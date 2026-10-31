import { getTranslations } from 'next-intl/server';

import { Badge, statusBadgeVariant } from '@/components/ui/badge';
import { SectionCard } from '@/components/ui/card';
import { DescriptionList } from '@/components/ui/description-list';
import { fetchMine } from '@/features/me/server/fetch';
import { orgTitle } from '@/features/org/metadata';
import { guardOrgPage } from '@/features/org/server/guard';
import { DispatchLink } from '@/features/posts-manage/components/dispatch-link';
import { EditPostForm } from '@/features/posts-manage/components/post-form';
import { PostRowActions } from '@/features/posts-manage/components/post-row-actions';
import { PostStats } from '@/features/posts-manage/components/post-stats';
import { postActions, toPostRow } from '@/features/posts-manage/post-status';
import { loadEventOptions, openPostPage } from '@/features/posts-manage/server/post';
import { Link } from '@/i18n/navigation';
import {
  getGetPostStatsUrl,
  type getPostStatsResponse,
} from '@/lib/api/generated/endpoints/feed/feed';

export const generateMetadata = orgTitle('post');

type Props = { params: Promise<{ locale: string; org: string; gonderi: string }> };

/**
 * Gönderi (WEB-011, BE-127 `getPostManage`): durum ve kitle, durum eylemleri (yayımla, sil/kaldır, bildir; listedekiyle
 * aynı `PostRowActions`), dağıtım bağlantısı (`dispatch_id`), sayılar (`getPostStats`) ve düzenleme (`updatePost`,
 * `If-Match` = bu okumanın ETag'i). Kaldırılmış gönderi yalnız durumuyla görünür; düzenlenemeyen durumda form yok.
 */
export default async function Page({ params }: Props) {
  return guardOrgPage(async () => {
    const { ctx, post } = await openPostPage(params, 'club');
    const actions = postActions(post.data);
    const [t, stats, events] = await Promise.all([
      getTranslations('postsManage'),
      actions.edit
        ? fetchMine<getPostStatsResponse>(getGetPostStatsUrl(post.data.post_id))
        : undefined,
      actions.edit ? loadEventOptions(ctx.orgId, post.data.event) : [],
    ]);
    return (
      <main id="main">
        <h1>{post.data.title || t(`form.kinds.${post.data.kind}`)}</h1>
        <p>
          <Link href={ctx.paths.posts}>{t('backToList')}</Link>
        </p>
        <DescriptionList>
          <dt>{t('list.status')}</dt>
          <dd>
            <Badge variant={statusBadgeVariant(post.data.status)}>
              {t(`statuses.${post.data.status}`)}
            </Badge>
          </dd>
          <dt>{t('list.audience')}</dt>
          <dd>{t(`audienceKinds.${post.data.audience_kind}`)}</dd>
          {post.data.reason_code ? (
            <>
              <dt>{t('list.moderation')}</dt>
              <dd>
                <code>{post.data.reason_code}</code>
              </dd>
            </>
          ) : null}
        </DescriptionList>
        <DispatchLink orgId={ctx.orgId} kind="club" dispatchId={post.data.dispatch_id} />
        <PostRowActions
          orgId={ctx.orgId}
          kind="club"
          post={toPostRow(post.data)}
          removedHref={ctx.paths.posts}
        />
        {stats ? <PostStats stats={stats} /> : null}
        {actions.edit ? (
          <SectionCard aria-labelledby="post-edit-title">
            <h2 id="post-edit-title">{t('editTitle')}</h2>
            <EditPostForm
              orgId={ctx.orgId}
              kind="club"
              post={post.data}
              etag={post.etag}
              events={events}
            />
          </SectionCard>
        ) : null}
      </main>
    );
  });
}
