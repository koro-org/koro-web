import { renderSellerOfferings } from '@/features/offerings/server/seller-pages';
import type { SearchParams } from '@/features/org/list';
import { orgTitle } from '@/features/org/metadata';
import { openOrgPage, type OrgRouteParams } from '@/features/org/server/context';
import { guardOrgPage } from '@/features/org/server/guard';

export const generateMetadata = orgTitle('offerings');

/**
 * Teklifler (`listOrgOfferings`, taslaklar dahil).
 * Satıcı sayfası: kulüp ve üniversite panelleri ortak `renderSellerOfferings`'i çizer (WEB-012, WEB-031).
 */
export default async function Page({
  params,
  searchParams,
}: OrgRouteParams & { searchParams: Promise<SearchParams> }) {
  const ctx = await openOrgPage(params, 'university');
  return guardOrgPage(async () => renderSellerOfferings(ctx, await searchParams));
}
