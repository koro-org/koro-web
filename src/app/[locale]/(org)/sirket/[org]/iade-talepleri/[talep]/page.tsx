import { getTranslations } from 'next-intl/server';
import { notFound } from 'next/navigation';

import { companyTitle } from '@/features/company/metadata';
import { companyAdminHint } from '@/features/company/roles';
import { openOrgPage, type OrgRouteParams } from '@/features/org/server/context';
import { guardOrgPage } from '@/features/org/server/guard';
import {
  RefundEvidenceDownload,
  WithdrawRefundRequest,
} from '@/features/refund-requests/components/refund-request-actions';
import { RefundRequestSummary } from '@/features/refund-requests/components/refund-request-summary';
import { isWaitingRefundRequest } from '@/features/refund-requests/model';
import { loadBuyerRefundRequest } from '@/features/refund-requests/server/load';
import { Link } from '@/i18n/navigation';
import { isUuid } from '@/lib/ids';

export const generateMetadata = companyTitle('refundRequest');

/**
 * Şirketin iade talebi (WEB-024; `getRefundRequest`, alıcı görünümü): kalem, tutar, neden + açıklama, iadenin gideceği
 * hesap (maskeli), durum ve tarihler, ret gerekçesi (finansın yazdığı gibi, Q-29), kabulde açılan iadenin durumu. Kanıt
 * indirme ve geri çekme şirket yöneticisi ipucunda (Go denetler; geri çekme yalnız karar verilmeden).
 */
export default async function Page({ params }: OrgRouteParams<{ talep: string }>) {
  const ctx = await openOrgPage(params, 'company');
  const { talep } = await params;
  if (!isUuid(talep)) notFound();
  return guardOrgPage(async () => {
    const [t, r] = await Promise.all([
      getTranslations('refundRequests.buyer'),
      loadBuyerRefundRequest(ctx.orgId, talep),
    ]);
    const admin = companyAdminHint(ctx.role);
    return (
      <main id="main">
        <p>
          <Link href={ctx.paths.company.refundRequests}>{t('back')}</Link>
        </p>
        <h1>{t('detailTitle', { orderNo: r.order_no })}</h1>
        <RefundRequestSummary
          request={r}
          viewer="buyer"
          orderHref={ctx.paths.company.order(r.order_id)}
        />
        {r.status === 'rejected' ? <p>{t('rejectedNote')}</p> : null}
        {admin && r.has_evidence ? (
          <div>
            <RefundEvidenceDownload refundRequestId={r.refund_request_id} />
          </div>
        ) : null}
        {admin && isWaitingRefundRequest(r.status) ? (
          <div>
            <WithdrawRefundRequest refundRequestId={r.refund_request_id} />
          </div>
        ) : null}
      </main>
    );
  });
}
