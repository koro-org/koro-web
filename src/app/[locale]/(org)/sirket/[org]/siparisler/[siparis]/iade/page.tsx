import { getTranslations } from 'next-intl/server';
import { notFound } from 'next/navigation';

import { SectionCard } from '@/components/ui/card';
import { companyTitle } from '@/features/company/metadata';
import { companyAdminHint } from '@/features/company/roles';
import { fetchMine } from '@/features/me/server/fetch';
import { openOrgPage, type OrgRouteParams } from '@/features/org/server/context';
import { guardOrgPage } from '@/features/org/server/guard';
import { RefundOptions } from '@/features/refund-requests/components/refund-options';
import { RefundRequestRows } from '@/features/refund-requests/components/refund-request-summary';
import { toRefundOptionView, toRefundRequestRow } from '@/features/refund-requests/model';
import { Link } from '@/i18n/navigation';
import {
  getListOrderRefundRequestsUrl,
  type listOrderRefundRequestsResponse,
} from '@/lib/api/generated/endpoints/payments/payments';
import { isUuid } from '@/lib/ids';

export const generateMetadata = companyTitle('orderRefund');

/**
 * Siparişin iade talebi sayfası (WEB-024; Q-26/Q-29, `listOrderRefundRequests`): kalem başına Go'nun talep edilebilir
 * tutarı, süresi ve engeli + kalem için talep formu (yalnız şirket yöneticisi ipucunda; işe alım görür) + siparişin
 * talepleri (en yeni önce). Başka şirketin siparişi Go'da 404. Tutar ve uygunluk istemcide hesaplanmaz.
 */
export default async function Page({ params }: OrgRouteParams<{ siparis: string }>) {
  const ctx = await openOrgPage(params, 'company');
  const { siparis } = await params;
  if (!isUuid(siparis)) notFound();
  return guardOrgPage(async () => {
    const [t, tBuyer, options] = await Promise.all([
      getTranslations('refundRequests.order'),
      getTranslations('refundRequests.buyer'),
      fetchMine<listOrderRefundRequestsResponse>(getListOrderRefundRequestsUrl(ctx.orgId, siparis)),
    ]);
    const admin = companyAdminHint(ctx.role);
    return (
      <main id="main">
        <p>
          <Link href={ctx.paths.company.order(options.order_id)}>{t('back')}</Link>
        </p>
        <h1>{t('title', { no: options.order_no })}</h1>
        <p>{t('intro')}</p>
        {admin ? null : <p>{tBuyer('adminOnly')}</p>}
        <SectionCard aria-labelledby="refund-lines-title">
          <h2 id="refund-lines-title">{t('linesTitle')}</h2>
          <RefundOptions
            orgId={ctx.orgId}
            orderId={options.order_id}
            currency={options.currency}
            lines={options.lines.map(toRefundOptionView)}
            admin={admin}
          />
        </SectionCard>
        <SectionCard aria-labelledby="refund-requests-title">
          <h2 id="refund-requests-title">{t('requestsTitle')}</h2>
          <RefundRequestRows
            rows={options.items.map(toRefundRequestRow)}
            hrefOf={ctx.paths.company.refundRequest}
            viewer="buyer"
            empty={t('noRequests')}
          />
        </SectionCard>
      </main>
    );
  });
}
