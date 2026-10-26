import { getTranslations } from 'next-intl/server';
import { notFound } from 'next/navigation';

import { orgTitle } from '@/features/org/metadata';
import { openOrgPage, type OrgRouteParams } from '@/features/org/server/context';
import { guardOrgPage } from '@/features/org/server/guard';
import { RefundEvidenceDownload } from '@/features/refund-requests/components/refund-request-actions';
import { RefundRequestSummary } from '@/features/refund-requests/components/refund-request-summary';
import { loadSellerRefundRequest } from '@/features/refund-requests/server/load';
import { Link } from '@/i18n/navigation';
import { isUuid } from '@/lib/ids';

export const generateMetadata = orgTitle('salesRefundRequest');

/**
 * Satılan kalemin iade talebi (WEB-024; `getRefundRequest`, satıcı görünümü): kalem, tutar, alıcının nedeni ve
 * açıklaması, durum, ret gerekçesi, açılan iadenin durumu; alıcının IBAN'ı ve kullanıcısı yok (Go göndermez, görünüm
 * modeli de taşımaz). Kanıt dosyası satıcıya açıktır (Q-29), yalnız tıklanınca. Karar Koro finansındadır.
 */
export default async function Page({ params }: OrgRouteParams<{ talep: string }>) {
  const ctx = await openOrgPage(params, 'club');
  const { talep } = await params;
  if (!isUuid(talep)) notFound();
  return guardOrgPage(async () => {
    const [t, r] = await Promise.all([
      getTranslations('refundRequests.seller'),
      loadSellerRefundRequest(ctx.orgId, talep),
    ]);
    return (
      <main id="main">
        <p>
          <Link href={ctx.paths.salesRefundRequests}>{t('back')}</Link>
        </p>
        <h1>{t('detailTitle', { orderNo: r.order_no })}</h1>
        <p>{t('decisionNote')}</p>
        <RefundRequestSummary request={r} viewer="seller" orderHref={ctx.paths.sale(r.order_id)} />
        {r.has_evidence ? (
          <div>
            <RefundEvidenceDownload refundRequestId={r.refund_request_id} />
          </div>
        ) : null}
      </main>
    );
  });
}
