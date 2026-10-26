'use client';

import { useFormatter, useTranslations } from 'next-intl';

import { ResultPanel } from '@/components/forms/result-panel';
import { Link } from '@/i18n/navigation';
import type { OrderDTO } from '@/lib/api/generated/model';
import { formatMoney } from '@/lib/money';
import { orgPanelPaths } from '@/lib/routes';

/**
 * Sepetten verilen sipariş(ler) (`createOrder` yanıtı; WEB-023, Q-25/Q-28). Go kalemleri para modeline göre böler:
 * model başına bir sipariş, her birinin kendi referans kodu ve havalesi (Model A: farklı satıcılar tek havale; Model C:
 * satıcılara doğrudan havale + Koro'nun payı). Kesin tutarlar yalnız buradan: Go'nun `payable_amount`,
 * `koro_collect_amount`, `direct_to_payee_amount` alanları biçimlenir, istemci toplamaz.
 */
const AMOUNTS = [
  ['payable', 'payable_amount'],
  ['koroCollect', 'koro_collect_amount'],
  ['directToPayee', 'direct_to_payee_amount'],
] as const satisfies readonly (readonly [string, keyof OrderDTO])[];

export function PlacedOrders({ orgId, orders }: { orgId: string; orders: readonly OrderDTO[] }) {
  const t = useTranslations('purchases.cart');
  const tOrder = useTranslations('purchases.order');
  const tStatus = useTranslations('purchases.orderStatuses');
  const format = useFormatter();
  const paths = orgPanelPaths('company', orgId).company;
  return (
    <ResultPanel title={t('placedTitle', { count: orders.length })}>
      <p>{t('placedNote')}</p>
      {orders.length > 1 ? <p>{t('splitNote')}</p> : null}
      <ul>
        {orders.map((o) => (
          <li key={o.order_id}>
            <article aria-labelledby={`placed-${o.order_id}`}>
              <h3 id={`placed-${o.order_id}`}>
                <Link href={paths.order(o.order_id)}>{t('orderNo', { no: o.order_no })}</Link>
              </h3>
              <dl>
                <dt>{tOrder('status')}</dt>
                <dd>{tStatus(o.status)}</dd>
                {o.model_code ? (
                  <>
                    <dt>{t('modelLabel')}</dt>
                    <dd>{t(`models.${o.model_code}`)}</dd>
                  </>
                ) : null}
                {AMOUNTS.map(([key, field]) => {
                  const value = o[field];
                  return value !== undefined && (value !== 0 || key === 'payable') ? (
                    <div key={key}>
                      <dt>{tOrder(`amounts.${key}`)}</dt>
                      <dd>{formatMoney(value, o.currency)}</dd>
                    </div>
                  ) : null;
                })}
                {o.expires_at ? (
                  <>
                    <dt>{tOrder('dates.expiresAt')}</dt>
                    <dd>
                      <time dateTime={o.expires_at}>
                        {format.dateTime(new Date(o.expires_at), {
                          dateStyle: 'long',
                          timeStyle: 'short',
                        })}
                      </time>
                    </dd>
                  </>
                ) : null}
              </dl>
              {o.lines.length > 0 ? (
                <ul aria-label={tOrder('linesTitle')}>
                  {o.lines.map((line) => (
                    <li key={line.line_id}>
                      {t('placedLine', { title: line.title_snapshot, quantity: line.quantity })}
                    </li>
                  ))}
                </ul>
              ) : null}
              {o.status === 'awaiting_payment' ? (
                <p>
                  <Link href={paths.orderPayment(o.order_id)}>{tOrder('paymentLink')}</Link>
                </p>
              ) : null}
            </article>
          </li>
        ))}
      </ul>
      <p>
        <Link href={paths.orders}>{t('allOrders')}</Link>
      </p>
    </ResultPanel>
  );
}
