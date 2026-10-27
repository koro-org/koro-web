import { renderSellerOffering } from '@/features/offerings/server/seller-pages';
import { orgTitle } from '@/features/org/metadata';
import { openOrgPage, type OrgRouteParams } from '@/features/org/server/context';
import { guardOrgPage } from '@/features/org/server/guard';

export const generateMetadata = orgTitle('offering');

/**
 * Teklif ayrıntısı (`getOffering` + ETag), eylemler ve taslak düzenleme.
 * Satıcı sayfası: kulüp ve üniversite panelleri ortak `renderSellerOffering`'i çizer (WEB-012, WEB-031).
 */
export default async function Page({ params }: OrgRouteParams<{ teklif: string }>) {
  const ctx = await openOrgPage(params, 'university');
  const { teklif } = await params;
  return guardOrgPage(() => renderSellerOffering(ctx, teklif));
}
