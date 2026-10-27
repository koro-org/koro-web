import { renderSellerInvoice } from '@/features/invoices/server/seller-pages';
import { orgTitle } from '@/features/org/metadata';
import { openOrgPage, type OrgRouteParams } from '@/features/org/server/context';
import { guardOrgPage } from '@/features/org/server/guard';

export const generateMetadata = orgTitle('invoice');

/**
 * Fatura ayrıntısı (`getInvoice`): PDF ve belge yükleme.
 * Satıcı sayfası: kulüp ve üniversite panelleri ortak `renderSellerInvoice`'i çizer (WEB-012, WEB-031).
 */
export default async function Page({ params }: OrgRouteParams<{ fatura: string }>) {
  const ctx = await openOrgPage(params, 'university');
  const { fatura } = await params;
  return guardOrgPage(() => renderSellerInvoice(ctx, fatura));
}
