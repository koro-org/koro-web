import { getTranslations } from 'next-intl/server';

import { orgTitle } from '@/features/org/metadata';
import { openOrgPage, type OrgRouteParams } from '@/features/org/server/context';
import { guardOrgPage } from '@/features/org/server/guard';
import { CreatePostForm } from '@/features/posts-manage/components/post-form';
import { loadEventOptions } from '@/features/posts-manage/server/post';

export const generateMetadata = orgTitle('newPost');

/** Yeni gönderi (taslak; `createPost`). Kitle: herkese açık ya da takipçiler. */
export default async function Page({ params }: OrgRouteParams) {
  const ctx = await openOrgPage(params, 'club');
  return guardOrgPage(async () => {
    const [t, events] = await Promise.all([
      getTranslations('postsManage'),
      loadEventOptions(ctx.orgId),
    ]);
    return (
      <main id="main">
        <h1>{t('newTitle')}</h1>
        <p>{t('newIntro')}</p>
        <CreatePostForm orgId={ctx.orgId} kind="club" events={events} />
      </main>
    );
  });
}
