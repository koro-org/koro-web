import { orgTitle } from '@/features/org/metadata';
import { openOrgPage, type OrgRouteParams } from '@/features/org/server/context';
import { guardOrgPage } from '@/features/org/server/guard';
import { renderTargetedPost } from '@/features/posts-manage/server/pages';

export const generateMetadata = orgTitle('newTargetedPost');

/** Hedefli gönderi (`createTargetedPost`): ortak `renderTargetedPost` (kitle panele göre). */
export default async function Page({ params }: OrgRouteParams) {
  const ctx = await openOrgPage(params, 'company');
  return guardOrgPage(async () => renderTargetedPost(ctx));
}
