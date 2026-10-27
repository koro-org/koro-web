import { orgTitle } from '@/features/org/metadata';
import { openOrgPage, type OrgRouteParams } from '@/features/org/server/context';
import { guardOrgPage } from '@/features/org/server/guard';
import { renderSellerPayouts } from '@/features/payouts/server/seller-pages';

export const generateMetadata = orgTitle('payouts');

/**
 * Hakediş ödemeleri (`listOrgPayouts`).
 * Satıcı sayfası: kulüp ve üniversite panelleri ortak `renderSellerPayouts`'i çizer (WEB-012, WEB-031).
 */
export default async function Page({ params }: OrgRouteParams) {
  const ctx = await openOrgPage(params, 'university');
  return guardOrgPage(() => renderSellerPayouts(ctx));
}
