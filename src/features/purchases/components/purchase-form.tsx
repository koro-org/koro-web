'use client';

import { useFormatter, useTranslations } from 'next-intl';
import { useState } from 'react';
import { z } from 'zod';

import { ApiForm } from '@/components/forms/api-form';
import { SelectField, SubmitButton, TextField } from '@/components/forms/fields';
import { ResultPanel } from '@/components/forms/result-panel';
import { useStepUpGuard } from '@/components/forms/step-up';
import { Link } from '@/i18n/navigation';
import { createOrder } from '@/lib/api/generated/endpoints/orders/orders';
import type { OrderDTO } from '@/lib/api/generated/model';
import { CreateOrderBody } from '@/lib/api/generated/zod/orders/orders.zod';
import { okData } from '@/lib/api/http';
import { useApiForm } from '@/lib/forms/use-api-form';
import { useIdempotencyKeeper } from '@/lib/idempotency';
import { formatMoney } from '@/lib/money';
import { orgPanelPaths } from '@/lib/routes';

/**
 * Satın alma (`createOrder`; WEB-013, 03 k25): şirket yöneticisi bir teklifi şirket adına, şirketin **doğrulanmış**
 * fatura bilgisine (alıcı tarafı) sipariş eder. İstemci yalnız teklif, adet ve fatura bilgisini gönderir; fiyat, KDV,
 * tevkifat ve komisyon Go'da yürürlükteki ticaret politikasından hesaplanır ve yanıtın siparişlerinde görünür (farklı
 * para modelindeki kalemler ayrı sipariş olur). `Idempotency-Key` zorunlu: aynı gövdeyle yeniden deneme aynı siparişi
 * döndürür, çift sipariş olmaz. Kart/ödeme sağlayıcısı yok: ödeme havaleyle, siparişin ödeme talimatından.
 */
const B = CreateOrderBody.shape;
const schema = z.object({
  buyer_party_id: B.buyer_party_id,
  quantity: z.coerce.number().pipe(B.lines.element.shape.quantity),
});

export type BuyerPartyOption = { partyId: string; title: string };

export function PurchaseForm({
  orgId,
  offeringId,
  parties,
  perBuyerLimit,
}: {
  orgId: string;
  offeringId: string;
  /** Şirketin doğrulanmış alıcı fatura bilgileri (ipucu; Go yine denetler). */
  parties: readonly BuyerPartyOption[];
  perBuyerLimit?: number;
}) {
  const t = useTranslations('purchases.buy');
  const guard = useStepUpGuard();
  const idempotency = useIdempotencyKeeper();
  const [placed, setPlaced] = useState<OrderDTO[]>();
  const paths = orgPanelPaths('company', orgId);
  const form = useApiForm(schema, {
    buyer_party_id: parties.length === 1 ? parties[0]!.partyId : '',
    quantity: 1,
  });
  if (placed) return <PlacedOrders orgId={orgId} orders={placed} />;
  return (
    <section aria-labelledby="purchase-title">
      <h2 id="purchase-title">{t('title')}</h2>
      <p>{t('intro')}</p>
      {parties.length === 0 ? (
        <p>
          {t('noParty')} <Link href={paths.legalParties}>{t('partiesLink')}</Link>
        </p>
      ) : null}
      <ApiForm
        id="purchase"
        form={form}
        labels={{ buyer_party_id: t('party'), quantity: t('quantity') }}
        submit={({ buyer_party_id, quantity }) =>
          guard(async () => {
            const body = { buyer_party_id, lines: [{ offering_id: offeringId, quantity }] };
            return okData(await createOrder(orgId, body, { headers: idempotency.headers(body) }));
          })
        }
        onSuccess={(result) => {
          idempotency.reset();
          setPlaced(result.orders);
        }}
      >
        <SelectField
          name="buyer_party_id"
          empty={t('chooseParty')}
          options={parties.map((p) => ({ value: p.partyId, label: p.title }))}
          hint={t('partyHint')}
          required
        />
        <TextField
          name="quantity"
          type="number"
          inputMode="numeric"
          step={1}
          hint={perBuyerLimit ? t('perBuyerLimit', { count: perBuyerLimit }) : undefined}
          required
        />
        <p>{t('priceNote')}</p>
        <SubmitButton>{t('submit')}</SubmitButton>
      </ApiForm>
    </section>
  );
}

/** Verilen sipariş(ler): tutarlar Go'nun; her biri kendi havale referansıyla ödenir. */
function PlacedOrders({ orgId, orders }: { orgId: string; orders: readonly OrderDTO[] }) {
  const t = useTranslations('purchases.buy');
  const tStatus = useTranslations('purchases.orderStatuses');
  const format = useFormatter();
  const paths = orgPanelPaths('company', orgId).company;
  return (
    <ResultPanel title={t('placedTitle', { count: orders.length })}>
      {orders.length > 1 ? <p>{t('splitNote')}</p> : null}
      <ul>
        {orders.map((o) => (
          <li key={o.order_id}>
            <p>
              <Link href={paths.order(o.order_id)}>{t('orderNo', { no: o.order_no })}</Link> ·{' '}
              {tStatus(o.status)}
              {o.payable_amount !== undefined
                ? ` · ${formatMoney(o.payable_amount, o.currency)}`
                : null}
            </p>
            {o.expires_at ? (
              <p>
                {t('payBefore', {
                  date: format.dateTime(new Date(o.expires_at), {
                    dateStyle: 'long',
                    timeStyle: 'short',
                  }),
                })}
              </p>
            ) : null}
            {o.status === 'awaiting_payment' ? (
              <p>
                <Link href={paths.orderPayment(o.order_id)}>{t('paymentLink')}</Link>
              </p>
            ) : null}
          </li>
        ))}
      </ul>
    </ResultPanel>
  );
}
