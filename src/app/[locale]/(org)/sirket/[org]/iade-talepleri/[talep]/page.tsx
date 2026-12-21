import { getTranslations } from 'next-intl/server';
import { notFound } from 'next/navigation';

import { PanelBaslik, PanelSayfa } from '@/components/koro/panel/panel-p2';
import { companyTitle } from '@/features/company/metadata';
import { companyAdminHint } from '@/features/company/roles';
import { EvidenceFile } from '@/features/files/components/evidence-file';
import { openOrgPage, type OrgRouteParams } from '@/features/org/server/context';
import { guardOrgPage } from '@/features/org/server/guard';
import {
  RefundEvidenceDownload,
  ReplaceRefundRequestEvidence,
  WithdrawRefundRequest,
} from '@/features/refund-requests/components/refund-request-actions';
import { RefundRequestSummary } from '@/features/refund-requests/components/refund-request-summary';
import { isWaitingRefundRequest } from '@/features/refund-requests/model';
import { loadBuyerRefundRequest } from '@/features/refund-requests/server/load';
import { isUuid } from '@/lib/ids';

export const generateMetadata = companyTitle('refundRequest');

/**
 * Şirketin iade talebi (WEB-024; `getRefundRequest`, alıcı görünümü): kalem, tutar, neden + açıklama, iadenin gideceği
 * hesap (maskeli), durum ve tarihler, ret gerekçesi (finansın yazdığı gibi, Q-29), kabulde açılan iadenin durumu. Kanıt
 * indirme ve geri çekme şirket yöneticisi ipucunda (Go denetler; geri çekme yalnız karar verilmeden). Reddedilmiş kanıt
 * rozeti; bekleyen talepte yönetici kanıtı yeniden yükler (BE-154b).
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
        <PanelSayfa genis>
          <PanelBaslik geri={{ href: ctx.paths.company.refundRequests, label: t('back') }}>
            {t('detailTitle', { orderNo: r.order_no })}
          </PanelBaslik>
          <RefundRequestSummary
            request={r}
            viewer="buyer"
            orderHref={ctx.paths.company.order(r.order_id)}
          />
          {r.status === 'rejected' ? <p>{t('rejectedNote')}</p> : null}
          {r.has_evidence ? (
            <div>
              <EvidenceFile
                purpose="refund_request_evidence"
                state={r.evidence_file_state}
                download={
                  admin ? <RefundEvidenceDownload refundRequestId={r.refund_request_id} /> : null
                }
                replace={
                  admin && isWaitingRefundRequest(r.status) ? (
                    <ReplaceRefundRequestEvidence
                      refundRequestId={r.refund_request_id}
                      orgId={ctx.orgId}
                    />
                  ) : undefined
                }
              />
            </div>
          ) : null}
          {admin && isWaitingRefundRequest(r.status) ? (
            <div>
              <WithdrawRefundRequest refundRequestId={r.refund_request_id} />
            </div>
          ) : null}
        </PanelSayfa>
      </main>
    );
  });
}
