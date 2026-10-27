import { orgTitle } from '@/features/org/metadata';
import { openOrgPage, type OrgRouteParams } from '@/features/org/server/context';
import { guardOrgPage } from '@/features/org/server/guard';
import { renderSellerPayees } from '@/features/payees/server/seller-pages';

export const generateMetadata = orgTitle('payments');

/**
 * Ödemeler: alacaklılar ve hakediş bakiyeleri.
 * Satıcı sayfası: kulüp ve üniversite panelleri ortak `renderSellerPayees`'i çizer (WEB-012, WEB-031).
 */
export default async function Page({ params }: OrgRouteParams) {
  const ctx = await openOrgPage(params, 'university');
  return guardOrgPage(() => renderSellerPayees(ctx));
}
