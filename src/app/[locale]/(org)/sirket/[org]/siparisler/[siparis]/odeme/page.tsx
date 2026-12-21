import { getTranslations } from 'next-intl/server';
import { notFound } from 'next/navigation';

import { PanelBaslik, PanelSayfa } from '@/components/koro/panel/panel-p2';
import { Notice } from '@/components/ui/notice';
import { companyTitle } from '@/features/company/metadata';
import { openOrgPage, type OrgRouteParams } from '@/features/org/server/context';
import { guardOrgPage } from '@/features/org/server/guard';
import {
  PaymentInstructions,
  PaymentUnavailable,
} from '@/features/purchases/components/payment-instructions';
import { loadBuyerOrder } from '@/features/purchases/server/order';
import { readPaymentInstructions } from '@/features/purchases/server/payment';
import { isUuid } from '@/lib/ids';

export const generateMetadata = companyTitle('payment');

/**
 * Ödeme talimatı (WEB-013; `getOrderPaymentInstructions`): havale bilgileri ve referans kodu. Sipariş önce okunur
 * (bu şirketin siparişi mi; değilse 404), talimat ayrı sayfadadır: banka hesabı erişimi Go'da her okumada denetlenir,
 * sipariş ayrıntısına her bakışta okunmaz.
 */
export default async function Page({ params }: OrgRouteParams<{ siparis: string }>) {
  const ctx = await openOrgPage(params, 'company');
  const { siparis } = await params;
  if (!isUuid(siparis)) notFound();
  return guardOrgPage(async () => {
    const [t, order] = await Promise.all([
      getTranslations('purchases.payment'),
      loadBuyerOrder(ctx.orgId, siparis),
    ]);
    const read =
      order.status === 'awaiting_payment' ? await readPaymentInstructions(order.order_id) : null;
    return (
      <main id="main">
        <PanelSayfa genis>
          <PanelBaslik geri={{ href: ctx.paths.company.order(order.order_id), label: t('back') }}>
            {t('title', { no: order.order_no })}
          </PanelBaslik>
          {read === null ? (
            <Notice role="status" className="mb-4">
              {t('notAwaiting')}
            </Notice>
          ) : null}
          {read?.ok ? <PaymentInstructions instructions={read.instructions} /> : null}
          {read && !read.ok ? <PaymentUnavailable code={read.code} /> : null}
        </PanelSayfa>
      </main>
    );
  });
}
