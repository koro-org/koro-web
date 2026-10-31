import type { SearchParams } from '@/features/org/list';
import { orgTitle } from '@/features/org/metadata';
import { openOrgPage, type OrgRouteParams } from '@/features/org/server/context';
import { guardOrgPage } from '@/features/org/server/guard';
import { renderPostList } from '@/features/posts-manage/server/pages';

export const generateMetadata = orgTitle('posts');

/** Gönderiler/duyurular (`listOrgPostsManage`; WEB-011, şirket WEB-052): ortak `renderPostList`. */
export default async function Page({
  params,
  searchParams,
}: OrgRouteParams & { searchParams: Promise<SearchParams> }) {
  const ctx = await openOrgPage(params, 'company');
  return guardOrgPage(async () => renderPostList(ctx, await searchParams));
}
