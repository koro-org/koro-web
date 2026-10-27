import { orgTitle } from '@/features/org/metadata';
import { openOrgPage, type OrgRouteParams } from '@/features/org/server/context';
import { guardOrgPage } from '@/features/org/server/guard';
import { renderSellerPayee } from '@/features/payees/server/seller-pages';

export const generateMetadata = orgTitle('payee');

/**
 * Alacaklı ayrıntısı: bakiye, banka hesapları (maskeli), hesap başvurusu.
 * Satıcı sayfası: kulüp ve üniversite panelleri ortak `renderSellerPayee`'i çizer (WEB-012, WEB-031).
 */
export default async function Page({ params }: OrgRouteParams<{ alacakli: string }>) {
  const ctx = await openOrgPage(params, 'university');
  const { alacakli } = await params;
  return guardOrgPage(() => renderSellerPayee(ctx, alacakli));
}
