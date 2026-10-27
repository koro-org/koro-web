import { orgTitle } from '@/features/org/metadata';
import { openOrgPage, type OrgRouteParams } from '@/features/org/server/context';
import { guardOrgPage } from '@/features/org/server/guard';
import { renderSellerRefundRequest } from '@/features/refund-requests/server/seller-pages';

export const generateMetadata = orgTitle('salesRefundRequest');

/**
 * Satılan kalemin iade talebi (`getRefundRequest`, satıcı görünümü).
 * Satıcı sayfası: kulüp ve üniversite panelleri ortak `renderSellerRefundRequest`'i çizer (WEB-012, WEB-031).
 */
export default async function Page({ params }: OrgRouteParams<{ talep: string }>) {
  const ctx = await openOrgPage(params, 'university');
  const { talep } = await params;
  return guardOrgPage(() => renderSellerRefundRequest(ctx, talep));
}
