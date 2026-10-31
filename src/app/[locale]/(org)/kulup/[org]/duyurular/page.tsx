import { getTranslations } from 'next-intl/server';

import { actionBarClassName } from '@/components/ui/action-bar';
import { buttonVariants } from '@/components/ui/button';
import { fetchMine } from '@/features/me/server/fetch';
import { FilterNav } from '@/features/org/components/filter-nav';
import { enumParam, ORG_PAGE_SIZE, type SearchParams, STATUS_PARAM } from '@/features/org/list';
import { orgTitle } from '@/features/org/metadata';
import { openOrgPage, type OrgRouteParams } from '@/features/org/server/context';
import { guardOrgPage } from '@/features/org/server/guard';
import { ManagedPostList } from '@/features/posts-manage/components/managed-post-list';
import { POST_STATUSES } from '@/features/posts-manage/post-status';
import { Pager } from '@/features/public/components/pager';
import { CURSOR_PARAM, readCursor } from '@/features/public/paths';
import { Link } from '@/i18n/navigation';
import {
  getListOrgPostsManageUrl,
  type listOrgPostsManageResponse,
} from '@/lib/api/generated/endpoints/feed/feed';

export const generateMetadata = orgTitle('posts');

/**
 * Kulübün gönderileri/duyuruları (`listOrgPostsManage`; WEB-011). Gönderi kişisel veri değil: sonraki sayfa imleci
 * URL'de (`?sonraki=`, etkinlik listesiyle aynı `Pager`); süzgeç Go'nun durum değeri.
 */
export default async function Page({
  params,
  searchParams,
}: OrgRouteParams & { searchParams: Promise<SearchParams> }) {
  const ctx = await openOrgPage(params, 'club');
  return guardOrgPage(async () => {
    const search = await searchParams;
    const status = enumParam(search, STATUS_PARAM, POST_STATUSES);
    const cursor = readCursor(search[CURSOR_PARAM]);
    const [t, page] = await Promise.all([
      getTranslations('postsManage'),
      fetchMine<listOrgPostsManageResponse>(
        getListOrgPostsManageUrl(ctx.orgId, {
          limit: ORG_PAGE_SIZE,
          cursor,
          ...(status ? { status: [status] } : {}),
        }),
      ),
    ]);
    return (
      <main id="main">
        <h1>{t('list.title')}</h1>
        <ul className={actionBarClassName}>
          <li>
            <Link className={buttonVariants({ variant: 'outline' })} href={ctx.paths.newPost}>
              {t('list.new')}
            </Link>
          </li>
          <li>
            <Link
              className={buttonVariants({ variant: 'outline' })}
              href={ctx.paths.newTargetedPost}
            >
              {t('list.newTargeted')}
            </Link>
          </li>
        </ul>
        <FilterNav
          label={t('list.statusFilter')}
          path={ctx.paths.posts}
          name={STATUS_PARAM}
          current={status}
          options={[
            { label: t('list.allStatuses') },
            ...POST_STATUSES.map((value) => ({ value, label: t(`statuses.${value}`) })),
          ]}
        />
        <ManagedPostList orgId={ctx.orgId} kind="club" items={page.items} />
        <Pager
          path={ctx.paths.posts}
          nextCursor={page.next_cursor}
          query={status ? { [STATUS_PARAM]: status } : {}}
        />
      </main>
    );
  });
}
