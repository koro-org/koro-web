import { orgTitle } from '@/features/org/metadata';
import { openOrgPage, type OrgRouteParams } from '@/features/org/server/context';
import { guardOrgPage } from '@/features/org/server/guard';
import { renderSellerPayout } from '@/features/payouts/server/seller-pages';

export const generateMetadata = orgTitle('payout');

/**
 * Hakediş ödemesi ayrıntısı (`getOrgPayout`).
 * Satıcı sayfası: kulüp ve üniversite panelleri ortak `renderSellerPayout`'i çizer (WEB-012, WEB-031).
 */
export default async function Page({ params }: OrgRouteParams<{ hakedis: string }>) {
  const ctx = await openOrgPage(params, 'university');
  const { hakedis } = await params;
  return guardOrgPage(() => renderSellerPayout(ctx, hakedis));
}
