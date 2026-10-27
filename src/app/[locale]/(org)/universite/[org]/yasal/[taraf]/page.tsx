import { renderSellerLegalParty } from '@/features/legal-parties/server/seller-pages';
import { orgTitle } from '@/features/org/metadata';
import { openOrgPage, type OrgRouteParams } from '@/features/org/server/context';
import { guardOrgPage } from '@/features/org/server/guard';

export const generateMetadata = orgTitle('legalParty');

/**
 * Hukuki taraf ayrıntısı (`getOrgLegalParty`) ve belgeler.
 * Satıcı sayfası: kulüp ve üniversite panelleri ortak `renderSellerLegalParty`'i çizer (WEB-012, WEB-031).
 */
export default async function Page({ params }: OrgRouteParams<{ taraf: string }>) {
  const ctx = await openOrgPage(params, 'university');
  const { taraf } = await params;
  return guardOrgPage(() => renderSellerLegalParty(ctx, taraf));
}
