'use client';

import { useFormatter, useTranslations } from 'next-intl';

import { ResultPanel } from '@/components/forms/result-panel';
import { Badge, statusBadgeVariant } from '@/components/ui/badge';
import { buttonVariants } from '@/components/ui/button';
import { CardList, CardListItem } from '@/components/ui/card-list';
import { DescriptionList } from '@/components/ui/description-list';
import { Link } from '@/i18n/navigation';
import type { OrderDTO } from '@/lib/api/generated/model';
import { orgPanelPaths } from '@/lib/routes';

import { type OrderAmountKey, OrderAmountItems } from './amounts';

/**
 * Sepetten verilen sipariş(ler) (`createOrder` yanıtı; WEB-023, Q-25/Q-28). Go kalemleri para modeline göre böler:
 * model başına bir sipariş, her birinin kendi referans kodu ve havalesi (Model A: farklı satıcılar tek havale; Model C:
 * satıcılara doğrudan havale + Koro'nun payı). Kesin tutarlar yalnız buradan: Go'nun `payable_amount`,
 * `koro_collect_amount`, `direct_to_payee_amount` alanları biçimlenir, istemci toplamaz.
 */
const AMOUNTS: readonly OrderAmountKey[] = ['payable', 'koroCollect', 'directToPayee'];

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
      <CardList>
        {orders.map((o) => (
          <CardListItem key={o.order_id}>
            <article aria-labelledby={`placed-${o.order_id}`}>
              <h3 id={`placed-${o.order_id}`}>
                <Link href={paths.order(o.order_id)}>{t('orderNo', { no: o.order_no })}</Link>
              </h3>
              <DescriptionList>
                <dt>{tOrder('status')}</dt>
                <dd>
                  <Badge variant={statusBadgeVariant(o.status)}>{tStatus(o.status)}</Badge>
                </dd>
                {o.model_code ? (
                  <>
                    <dt>{t('modelLabel')}</dt>
                    <dd>{t(`models.${o.model_code}`)}</dd>
                  </>
                ) : null}
                <OrderAmountItems amounts={o} keys={AMOUNTS} />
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
              </DescriptionList>
              {o.lines.length > 0 ? (
                <ul aria-label={tOrder('linesTitle')} className="list-disc ps-5 text-sm">
                  {o.lines.map((line) => (
                    <li key={line.line_id}>
                      {t('placedLine', { title: line.title_snapshot, quantity: line.quantity })}
                    </li>
                  ))}
                </ul>
              ) : null}
              {o.status === 'awaiting_payment' ? (
                <p>
                  <Link href={paths.orderPayment(o.order_id)} className={buttonVariants()}>
                    {tOrder('paymentLink')}
                  </Link>
                </p>
              ) : null}
            </article>
          </CardListItem>
        ))}
      </CardList>
      <p>
        <Link href={paths.orders}>{t('allOrders')}</Link>
      </p>
    </ResultPanel>
  );
}
