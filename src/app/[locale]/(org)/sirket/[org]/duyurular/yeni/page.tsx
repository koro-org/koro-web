import { orgTitle } from '@/features/org/metadata';
import { openOrgPage, type OrgRouteParams } from '@/features/org/server/context';
import { guardOrgPage } from '@/features/org/server/guard';
import { renderNewPost } from '@/features/posts-manage/server/pages';

export const generateMetadata = orgTitle('newPost');

/** Yeni gönderi (taslak; `createPost`): ortak `renderNewPost`. */
export default async function Page({ params }: OrgRouteParams) {
  const ctx = await openOrgPage(params, 'company');
  return guardOrgPage(async () => renderNewPost(ctx));
}
