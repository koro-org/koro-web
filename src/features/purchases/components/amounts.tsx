import { useFormatter, useTranslations } from 'next-intl';

import type { OrderDTO, OrderLineDTO } from '@/lib/api/generated/model';
import { formatMoney, formatRateBp } from '@/lib/money';

/**
 * Siparişin ve kalemin tutar satırları (`<dl>` içeriği; WEB-025): sipariş ayrıntısı, verilen siparişler ve sepetin
 * önizlemesi (`quoteOrder`'ın `OrderQuoteDTO`/`OrderQuoteLineDTO`'su `OrderDTO`/`OrderLineDTO` ile aynı adları taşır)
 * aynı parçayı kullanır. Değerler yalnız Go'nun kuruş alanlarıdır; burada yalnız biçimlenir, toplanmaz. Sunucu ve
 * istemci bileşeninde çalışır (eşzamanlı, `useTranslations`).
 */
const ORDER_AMOUNT_FIELDS = {
  subtotal: 'subtotal_amount',
  vat: 'vat_amount',
  vatWithheld: 'vat_withheld_amount',
  buyerFee: 'buyer_fee_amount',
  total: 'total_amount',
  payable: 'payable_amount',
  koroCollect: 'koro_collect_amount',
  directToPayee: 'direct_to_payee_amount',
  paid: 'paid_amount',
  refunded: 'refunded_amount',
} as const satisfies Record<string, keyof OrderDTO>;

export type OrderAmountKey = keyof typeof ORDER_AMOUNT_FIELDS;

type OrderAmounts = Partial<
  Record<(typeof ORDER_AMOUNT_FIELDS)[OrderAmountKey], number | undefined>
> & { currency: string };

/** Sipariş tutarları, verilen sırayla; sıfır tutar gösterilmez (ödenecek her zaman). */
export function OrderAmountItems({
  amounts,
  keys,
}: {
  amounts: OrderAmounts;
  keys: readonly OrderAmountKey[];
}) {
  const t = useTranslations('purchases.order.amounts');
  return (
    <>
      {keys.map((key) => {
        const value = amounts[ORDER_AMOUNT_FIELDS[key]];
        return value !== undefined && (value !== 0 || key === 'payable') ? (
          <div key={key} data-amount={key}>
            <dt>{t(key)}</dt>
            <dd className={key === 'payable' ? 'font-semibold tabular-nums' : 'tabular-nums'}>
              {formatMoney(value, amounts.currency)}
            </dd>
          </div>
        ) : null;
      })}
    </>
  );
}

type LineAmounts = Pick<
  OrderLineDTO,
  | 'unit_price_amount'
  | 'net_amount'
  | 'vat_amount'
  | 'vat_rate_bp'
  | 'vat_withheld_amount'
  | 'buyer_fee_amount'
  | 'payable_amount'
>;

/** Kalemin tutarları (alıcı görünümü): birim fiyat, net, KDV (oranıyla), tevkifat ve ücret (sıfır değilse), ödenecek. */
export function LineAmountItems({ line, currency }: { line: LineAmounts; currency: string }) {
  const t = useTranslations('purchases.order.line');
  return (
    <>
      <dt>{t('unitPrice')}</dt>
      <dd>{formatMoney(line.unit_price_amount, currency)}</dd>
      <dt>{t('net')}</dt>
      <dd>{formatMoney(line.net_amount, currency)}</dd>
      <dt>{t('vat')}</dt>
      <dd>
        {formatMoney(line.vat_amount, currency)} ({formatRateBp(line.vat_rate_bp)})
      </dd>
      {line.vat_withheld_amount !== 0 ? (
        <>
          <dt>{t('vatWithheld')}</dt>
          <dd>{formatMoney(line.vat_withheld_amount, currency)}</dd>
        </>
      ) : null}
      {line.buyer_fee_amount !== 0 ? (
        <>
          <dt>{t('buyerFee')}</dt>
          <dd>{formatMoney(line.buyer_fee_amount, currency)}</dd>
        </>
      ) : null}
      <dt>{t('payable')}</dt>
      <dd className="font-semibold tabular-nums">{formatMoney(line.payable_amount, currency)}</dd>
    </>
  );
}

/**
 * Düşen kalem (BE-134 `dropped_at`): ödenmemiş siparişte teklifi iptal edildiği için siparişten çıkan kalem. Tutarları
 * kalemde donmuş durur ama sipariş tutarlarına girmez; hiç ödenmez, teslim edilmez. Alıcı ve satıcı görünümü ortak.
 */
export function DroppedLineNote({ at, view }: { at: string; view: 'buyer' | 'seller' }) {
  const t = useTranslations('purchases.dropped');
  const format = useFormatter();
  return (
    <p>
      {t.rich(view, {
        date: format.dateTime(new Date(at), { dateStyle: 'medium', timeStyle: 'short' }),
        time: (chunks) => <time dateTime={at}>{chunks}</time>,
      })}
    </p>
  );
}
