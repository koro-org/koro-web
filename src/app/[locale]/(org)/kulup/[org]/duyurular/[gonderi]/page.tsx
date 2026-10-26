import { getTranslations } from 'next-intl/server';

import { fetchMine } from '@/features/me/server/fetch';
import { orgTitle } from '@/features/org/metadata';
import { guardOrgPage } from '@/features/org/server/guard';
import { EditPostForm } from '@/features/posts-manage/components/post-form';
import { PostStats } from '@/features/posts-manage/components/post-stats';
import { loadEventOptions, openPostPage } from '@/features/posts-manage/server/post';
import { Link } from '@/i18n/navigation';
import {
  getGetPostStatsUrl,
  type getPostStatsResponse,
} from '@/lib/api/generated/endpoints/feed/feed';

export const generateMetadata = orgTitle('post');

type Props = { params: Promise<{ locale: string; org: string; gonderi: string }> };

/**
 * Gönderi: sayılar (`getPostStats`) + düzenleme (`updatePost`, `If-Match`). Durum eylemleri (yayımla, sil, bildir)
 * listede: `getPost` okur görünümüdür, durum/kitle taşımaz (BE önerisi: yönetim görünümünde tek gönderi okuması).
 */
export default async function Page({ params }: Props) {
  return guardOrgPage(async () => {
    const { ctx, post } = await openPostPage(params, 'club');
    const [t, stats, events] = await Promise.all([
      getTranslations('postsManage'),
      fetchMine<getPostStatsResponse>(getGetPostStatsUrl(post.data.post_id)),
      loadEventOptions(ctx.orgId, post.data.event),
    ]);
    return (
      <main id="main">
        <h1>{post.data.title || t(`form.kinds.${post.data.kind}`)}</h1>
        <p>
          <Link href={ctx.paths.posts}>{t('backToList')}</Link>
        </p>
        <PostStats stats={stats} />
        <section aria-labelledby="post-edit-title">
          <h2 id="post-edit-title">{t('editTitle')}</h2>
          <EditPostForm
            orgId={ctx.orgId}
            kind="club"
            post={post.data}
            etag={post.etag}
            events={events}
          />
        </section>
      </main>
    );
  });
}
