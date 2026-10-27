import { renderSellerInvoices } from '@/features/invoices/server/seller-pages';
import type { SearchParams } from '@/features/org/list';
import { orgTitle } from '@/features/org/metadata';
import { openOrgPage, type OrgRouteParams } from '@/features/org/server/context';
import { guardOrgPage } from '@/features/org/server/guard';

export const generateMetadata = orgTitle('invoices');

/**
 * Faturalar (`listOrgInvoices`) ve süzgeçleri.
 * Satıcı sayfası: kulüp ve üniversite panelleri ortak `renderSellerInvoices`'i çizer (WEB-012, WEB-031).
 */
export default async function Page({
  params,
  searchParams,
}: OrgRouteParams & { searchParams: Promise<SearchParams> }) {
  const ctx = await openOrgPage(params, 'university');
  return guardOrgPage(async () => renderSellerInvoices(ctx, await searchParams));
}
