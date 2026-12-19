'use client';

import { useTranslations } from 'next-intl';

import { useRequestStepUp } from '@/components/forms/step-up';
import { HataKutusu, ikincilClassName } from '@/components/koro/panel/sayfa';
import { buttonVariants } from '@/components/ui/button';
import { UcSes } from '@/components/ui/uc-ses';
import type { OrderQuoteDTO, QuoteOrderOutputBody } from '@/lib/api/generated/model';
import { ApiError } from '@/lib/api/http';
import { useKeyTranslator } from '@/lib/forms/use-api-form';
import { formatMoney } from '@/lib/money';
import { cn } from '@/lib/utils';

import type { CartQuote, QuoteIdle } from '../cart/quote';
import { type OrderAmountKey, OrderAmountItems } from './amounts';

/**
 * Sepetin önizlemesi (WEB-025; BE-136 `quoteOrder`): model başına taslak sipariş kartı (ödeme biçimi, Go'nun toplamları,
 * sipariş birden çoksa hangi kalemin hangi siparişe düştüğü; adetler yalnız sepet tablosunda). Bütün tutarlar yanıttandır; kart yalnız ekrandaki sepetin yanıtıyla çizilir (`useCartQuote`). Önizleme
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

/** "Toplam" yalnız ödenecekten farklıysa (tevkifat) ayrı satırdır; eşitse aynı tutar iki kez yazılmaz. */
const quoteKeys = (o: OrderQuoteDTO) =>
  o.total_amount === o.payable_amount ? AMOUNTS.filter((key) => key !== 'total') : AMOUNTS;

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
    <section
      aria-labelledby="cart-quote-title"
      aria-busy={quote.pending || undefined}
      className="flex flex-col gap-3"
    >
      <h2 id="cart-quote-title" className="m-0 panel-baslik-3">
        {t('title')}
      </h2>
      {idle === 'party' ? (
        <p className={ikincilClassName}>{t('needsParty')}</p>
      ) : idle === 'quantity' ? (
        <p className={ikincilClassName}>{t('needsQuantity')}</p>
      ) : quote.pending ? (
        <p role="status" className={cn(ikincilClassName, 'flex items-center gap-3')}>
          <UcSes animated size="xs" />
          {t('pending')}
        </p>
      ) : quote.error !== undefined ? (
        <QuoteError quote={quote} formMessageKey={formMessageKey} refusedLines={refusedLines} />
      ) : quote.preview ? (
        <QuoteOrders {...quote.preview} />
      ) : null}
      <p className={ikincilClassName}>{t('note')}</p>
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
  if (!formMessageKey) {
    return (
      <p role="status" className="m-0 panel-govde font-medium text-destructive">
        {t('lineRefused', { count: Math.max(refusedLines, 1) })}
      </p>
    );
  }
  return (
    <>
      <HataKutusu small title={t('failed')} body={tk(formMessageKey)} />
      {mfa ? (
        <button
          type="button"
          onClick={async () => {
            if (await requestStepUp()) quote.retry();
          }}
          className={buttonVariants({ variant: 'secondary', size: 'sm', className: 'w-fit' })}
        >
          {t('verify')}
        </button>
      ) : (
        <button
          type="button"
          onClick={quote.retry}
          className={buttonVariants({ variant: 'secondary', size: 'sm', className: 'w-fit' })}
        >
          {t('retry')}
        </button>
      )}
    </>
  );
}

function QuoteOrders({ orders, estimated_totals: totals = [] }: QuoteOrderOutputBody) {
  const t = useTranslations('purchases.cart');
  const tQuote = useTranslations('purchases.cart.quote');
  const single = orders.length === 1;
  // Eski ya da eksik yanıtta kısmi tutarı sepet toplamı diye gösterme. Her para birimi bir kez gelmeli.
  const remaining = new Set(orders.map((order) => order.currency));
  const complete =
    totals.length === remaining.size &&
    totals.every(
      ({ currency, payable_amount }) =>
        remaining.delete(currency) && Number.isSafeInteger(payable_amount) && payable_amount >= 0,
    );
  return (
    <>
      <div role="status" className="flex flex-col gap-1 tabular-nums">
        <p className="m-0 panel-govde font-semibold">
          {tQuote('orderCount', { count: orders.length })}
        </p>
        {complete ? (
          totals.map(({ currency, payable_amount }) => (
            <p key={currency} className="m-0 text-lg font-bold">
              {tQuote('estimatedTotal', { amount: formatMoney(payable_amount, currency) })}
            </p>
          ))
        ) : (
          <p className={ikincilClassName}>{tQuote('totalUnavailable')}</p>
        )}
      </div>
      {!single ? <p className={ikincilClassName}>{tQuote('splitNote')}</p> : null}
      <ol className="m-0 flex list-none flex-col gap-4 p-0">
        {orders.map((o, i) => (
          <li key={`${o.model_code}-${i}`}>
            <article aria-labelledby={`quote-${i}`} className="flex flex-col gap-2">
              <h3 id={`quote-${i}`} className={single ? 'sr-only' : 'm-0 panel-baslik-3'}>
                {tQuote('orderTitle', { n: i + 1 })}
              </h3>
              <p className={ikincilClassName}>
                {t('modelLine', { model: t(`modelNames.${o.model_code}`) })}
              </p>
              <dl className="m-0 flex flex-col tabular-nums [&>div]:flex [&>div]:justify-between [&>div]:gap-3 [&>div]:border-t [&>div]:py-2 [&_dd]:m-0 [&_dd]:font-semibold [&_dt]:panel-govde [&_dt]:font-normal [&_dt]:text-muted-foreground [&>div[data-amount=payable]_dd]:text-xl [&>div[data-amount=payable]_dt]:font-semibold [&>div[data-amount=payable]_dt]:text-foreground">
                <OrderAmountItems amounts={o} keys={quoteKeys(o)} />
              </dl>
              {single ? null : (
                <ul aria-label={tQuote('linesLabel')} className="m-0 list-none p-0">
                  {o.lines.map((line) => (
                    <li key={line.offering_id} className={ikincilClassName}>
                      {line.title_snapshot}
                    </li>
                  ))}
                </ul>
              )}
            </article>
          </li>
        ))}
      </ol>
    </>
  );
}
