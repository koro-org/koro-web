'use client';

import { useTranslations } from 'next-intl';

import { useRequestStepUp } from '@/components/forms/step-up';
import type { OrderQuoteDTO } from '@/lib/api/generated/model';
import { ApiError } from '@/lib/api/http';
import { useKeyTranslator } from '@/lib/forms/use-api-form';

import type { CartQuote, QuoteIdle } from '../cart/quote';
import { type OrderAmountKey, OrderAmountItems } from './amounts';

/**
 * Sepetin önizlemesi (WEB-025; BE-136 `quoteOrder`): model başına taslak sipariş kartı (ödeme biçimi, Go'nun toplamları,
 * kalemler). Bütün tutarlar yanıttandır; kart yalnız ekrandaki sepetin yanıtıyla çizilir (`useCartQuote`). Önizleme
 * kesin değildir: stok ve fiyat sipariş anında kesinleşir (not her zaman görünür).
 */
const AMOUNTS: readonly OrderAmountKey[] = [
  'subtotal',
  'vat',
  'vatWithheld',
  'buyerFee',
  'total',
  'payable',
  'koroCollect',
  'directToPayee',
];

export function CartQuoteSection({
  quote,
  idle,
  formMessageKey,
  refusedLines = 0,
}: {
  quote: CartQuote;
  idle?: QuoteIdle;
  /** Satıra bağlanamayan önizleme hatasının iletisi (satır retleri satırda). */
  formMessageKey?: string;
  /** Önizlemenin reddettiği satır sayısı (her biri kendi satırında, BE-139/140). */
  refusedLines?: number;
}) {
  const t = useTranslations('purchases.cart.quote');
  return (
    <section aria-labelledby="cart-quote-title" aria-busy={quote.pending || undefined}>
      <h2 id="cart-quote-title">{t('title')}</h2>
      <p>{t('note')}</p>
      {idle === 'party' ? (
        <p>{t('needsParty')}</p>
      ) : idle === 'quantity' ? (
        <p>{t('needsQuantity')}</p>
      ) : quote.pending ? (
        <p role="status">{t('pending')}</p>
      ) : quote.error !== undefined ? (
        <QuoteError quote={quote} formMessageKey={formMessageKey} refusedLines={refusedLines} />
      ) : quote.orders ? (
        <QuoteOrders orders={quote.orders} />
      ) : null}
    </section>
  );
}

function QuoteError({
  quote,
  formMessageKey,
  refusedLines,
}: {
  quote: CartQuote;
  formMessageKey?: string;
  refusedLines: number;
}) {
  const t = useTranslations('purchases.cart.quote');
  const { tk } = useKeyTranslator();
  const requestStepUp = useRequestStepUp();
  const mfa =
    quote.error instanceof ApiError && quote.error.code === 'authz.mfa_required' && requestStepUp;
  return (
    <p role="status">
      {formMessageKey ? tk(formMessageKey) : t('lineRefused', { count: Math.max(refusedLines, 1) })}{' '}
      {mfa ? (
        <button
          type="button"
          onClick={async () => {
            if (await requestStepUp()) quote.retry();
          }}
        >
          {t('verify')}
        </button>
      ) : formMessageKey ? (
        <button type="button" onClick={quote.retry}>
          {t('retry')}
        </button>
      ) : null}
    </p>
  );
}

function QuoteOrders({ orders }: { orders: readonly OrderQuoteDTO[] }) {
  const t = useTranslations('purchases.cart');
  const tQuote = useTranslations('purchases.cart.quote');
  return (
    <>
      {orders.length > 1 ? <p>{tQuote('splitNote', { count: orders.length })}</p> : null}
      <ol>
        {orders.map((o, i) => (
          <li key={`${o.model_code}-${i}`}>
            <article aria-labelledby={`quote-${i}`}>
              <h3 id={`quote-${i}`}>{tQuote('orderTitle', { n: i + 1 })}</h3>
              <dl>
                <dt>{t('modelLabel')}</dt>
                <dd>{t(`models.${o.model_code}`)}</dd>
                <OrderAmountItems amounts={o} keys={AMOUNTS} />
              </dl>
              <ul aria-label={tQuote('linesLabel')}>
                {o.lines.map((line) => (
                  <li key={line.offering_id}>
                    {t('placedLine', { title: line.title_snapshot, quantity: line.quantity })}
                  </li>
                ))}
              </ul>
            </article>
          </li>
        ))}
      </ol>
    </>
  );
}
