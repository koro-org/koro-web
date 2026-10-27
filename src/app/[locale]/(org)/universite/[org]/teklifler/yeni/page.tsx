import { renderSellerNewOffering } from '@/features/offerings/server/seller-pages';
import { orgTitle } from '@/features/org/metadata';
import { openOrgPage, type OrgRouteParams } from '@/features/org/server/context';
import { guardOrgPage } from '@/features/org/server/guard';

export const generateMetadata = orgTitle('newOffering');

/**
 * Yeni teklif (taslak; `createOffering`).
 * Satıcı sayfası: kulüp ve üniversite panelleri ortak `renderSellerNewOffering`'i çizer (WEB-012, WEB-031).
 */
export default async function Page({ params }: OrgRouteParams) {
  const ctx = await openOrgPage(params, 'university');
  return guardOrgPage(() => renderSellerNewOffering(ctx));
}
