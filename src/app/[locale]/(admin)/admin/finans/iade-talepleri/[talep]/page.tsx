import { getTranslations } from 'next-intl/server';
import { notFound } from 'next/navigation';

import { SectionCard } from '@/components/ui/card';
import { CardList, CardListItem } from '@/components/ui/card-list';
import { DescriptionList } from '@/components/ui/description-list';
import { LinkRow } from '@/components/ui/link-row';
import { AdminPage } from '@/features/admin/components/admin-page';
import { Eye } from '@/features/admin/finance/components/eyes';
import { ORDER_PARAM } from '@/features/admin/finance/model';
import {
  AcceptedRefund,
  RefundRequestDecision,
} from '@/features/admin/finance/refund-requests/components/refund-request-decision';
import { toRefundRequestDetailView } from '@/features/admin/finance/view';
import { adminTitle } from '@/features/admin/metadata';
import { type AdminRouteParams, openAdminPage } from '@/features/admin/server/context';
import { guardAdminPage } from '@/features/admin/server/guard';
import { EvidenceFile } from '@/features/files/components/evidence-file';
import { fetchMine } from '@/features/me/server/fetch';
import { RefundEvidenceDownload } from '@/features/refund-requests/components/refund-request-actions';
import { RefundRequestSummary } from '@/features/refund-requests/components/refund-request-summary';
import { Link } from '@/i18n/navigation';
import {
  type adminGetRefundRequestResponse,
  getAdminGetRefundRequestUrl,
} from '@/lib/api/generated/endpoints/payments/payments';
import { isUuid } from '@/lib/ids';
import { formatMoney } from '@/lib/money';
import { ADMIN_PATHS } from '@/lib/routes';

export const generateMetadata = adminTitle('refundRequest');

const F = ADMIN_PATHS.finance;

/**
 * Alıcının iade talebi, finansın ayrıntısı (WEB-024; `adminGetRefundRequest`): talep (hedef IBAN maskeli), adımları kim
 * attı (dört göz gösterimi), kanıt (yalnız tıklanınca), para bağlamı (kalemin şu an iade edebileceği tutar ve iadeyi
 * karşılayabilecek ödemeler; Go'nun tutarları, hesap yok), karar adımları ve kabulün açtığı iade (`RefundCard`).
 */
export default async function Page({ params }: AdminRouteParams<{ talep: string }>) {
  const ctx = await openAdminPage(params);
  const { talep } = await params;
  if (!isUuid(talep)) notFound();
  return guardAdminPage(async () => {
    const [t, dto] = await Promise.all([
      getTranslations('admin.finance.refundRequests'),
      fetchMine<adminGetRefundRequestResponse>(getAdminGetRefundRequestUrl(talep)),
    ]);
    const r = toRefundRequestDetailView(dto);
    const money = (amount: number) => formatMoney(amount, r.currency);
    return (
      <AdminPage
        title={t('detailTitle', { orderNo: r.order_no })}
        back={{ href: F.refundRequests, label: t('back') }}
      >
        <RefundRequestSummary request={r} viewer="staff" orderHref={F.order(r.order_id)} />
        <DescriptionList>
          <Eye
            label={t('actors.requested')}
            by={r.requested_by}
            at={r.requested_at}
            me={ctx.userId}
          />
          <Eye label={t('actors.reviewed')} by={r.reviewed_by} at={r.reviewed_at} me={ctx.userId} />
          <Eye label={t('actors.decided')} by={r.decided_by} at={r.decided_at} me={ctx.userId} />
        </DescriptionList>
        {r.has_evidence ? (
          <div>
            <EvidenceFile
              purpose="refund_request_evidence"
              state={r.evidence_file_state}
              download={<RefundEvidenceDownload refundRequestId={r.refund_request_id} />}
            />
          </div>
        ) : null}
        <section aria-labelledby="refund-request-money-title">
          <h2 id="refund-request-money-title">{t('moneyTitle')}</h2>
          <DescriptionList>
            <dt>{t('lineRefundable')}</dt>
            <dd>{money(r.line_refundable_amount)}</dd>
          </DescriptionList>
          <h3>{t('payments')}</h3>
          {r.payments.length === 0 ? <p>{t('noPayments')}</p> : null}
          <CardList>
            {r.payments.map((p) => (
              <CardListItem key={p.payment_id}>
                <Link href={F.payment(p.payment_id)}>
                  {t('paymentRow', {
                    id: p.payment_id.slice(0, 8),
                    amount: money(p.available_amount),
                  })}
                </Link>
              </CardListItem>
            ))}
          </CardList>
          <LinkRow>
            <Link href={{ pathname: F.refunds, query: { [ORDER_PARAM]: r.order_id } }}>
              {t('refundsLink')}
            </Link>
          </LinkRow>
        </section>
        <RefundRequestDecision request={r} me={ctx.userId} roles={ctx.roles} />
        {r.refund ? (
          <SectionCard aria-labelledby="refund-request-refund-title">
            <h2 id="refund-request-refund-title">{t('refundTitle')}</h2>
            <AcceptedRefund
              refund={r.refund}
              me={ctx.userId}
              roles={ctx.roles}
              reauth={ctx.reauth}
            />
          </SectionCard>
        ) : null}
      </AdminPage>
    );
  });
}
