import { orgTitle } from '@/features/org/metadata';
import { openOrgPage, type OrgRouteParams } from '@/features/org/server/context';
import { guardOrgPage } from '@/features/org/server/guard';
import { renderSellerSale } from '@/features/sales/server/seller-pages';

export const generateMetadata = orgTitle('sale');

/**
 * Sipariş ayrıntısı, satıcı görünümü (`getOrder`; 03 k26).
 * Satıcı sayfası: kulüp ve üniversite panelleri ortak `renderSellerSale`'i çizer (WEB-012, WEB-031).
 */
export default async function Page({ params }: OrgRouteParams<{ siparis: string }>) {
  const ctx = await openOrgPage(params, 'university');
  const { siparis } = await params;
  return guardOrgPage(() => renderSellerSale(ctx, siparis));
}
