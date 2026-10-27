import type { SearchParams } from '@/features/org/list';
import { orgTitle } from '@/features/org/metadata';
import { openOrgPage, type OrgRouteParams } from '@/features/org/server/context';
import { guardOrgPage } from '@/features/org/server/guard';
import { renderSellerSales } from '@/features/sales/server/seller-pages';

export const generateMetadata = orgTitle('sales');

/**
 * Satışlar (`listOrgSales`) ve teslim eylemleri.
 * Satıcı sayfası: kulüp ve üniversite panelleri ortak `renderSellerSales`'i çizer (WEB-012, WEB-031).
 */
export default async function Page({
  params,
  searchParams,
}: OrgRouteParams & { searchParams: Promise<SearchParams> }) {
  const ctx = await openOrgPage(params, 'university');
  return guardOrgPage(async () => renderSellerSales(ctx, await searchParams));
}
