import type { SearchParams } from '@/features/org/list';
import { orgTitle } from '@/features/org/metadata';
import { openOrgPage, type OrgRouteParams } from '@/features/org/server/context';
import { guardOrgPage } from '@/features/org/server/guard';
import { renderDispatchList } from '@/features/outreach/server/pages';

export const generateMetadata = orgTitle('dispatches');

/** Dağıtımlar (`listDispatches`): ortak `renderDispatchList`. */
export default async function Page({
  params,
  searchParams,
}: OrgRouteParams & { searchParams: Promise<SearchParams> }) {
  const ctx = await openOrgPage(params, 'company');
  return guardOrgPage(async () => renderDispatchList(ctx, await searchParams));
}
