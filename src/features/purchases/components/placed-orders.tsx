'use client';

import { useFormatter, useTranslations } from 'next-intl';

import { focusOnMount } from '@/components/forms/focus';
import { DurumCipi, PanelBaslik, YalinKart } from '@/components/koro/panel/panel-p2';
import { ikincilClassName, TanimListesi } from '@/components/koro/panel/sayfa';
import { buttonVariants } from '@/components/ui/button';
import { Link } from '@/i18n/navigation';
import type { OrderDTO } from '@/lib/api/generated/model';
import { formatMoney } from '@/lib/money';
import { orgPanelPaths } from '@/lib/routes';

import { MOMENT_FORMAT } from '../moments';
import { type OrderAmountKey, OrderAmountItems } from './amounts';

/**
 * Sepetten verilen sipariş(ler) (`createOrder` yanıtı; WEB-023, Q-25/Q-28). Go kalemleri para modeline göre böler:
 * model başına bir sipariş, her birinin kendi referans kodu ve havalesi (Model A: farklı satıcılar tek havale; Model C:
 * satıcılara doğrudan havale + Koro'nun payı). Kesin tutarlar yalnız buradan: Go'nun `payable_amount`,
 * `koro_collect_amount`, `direct_to_payee_amount` alanları biçimlenir, istemci toplamaz. Görünüm koro-design
 * `sepet.html?durum=verildi` (WEB-114): "Siparişin oluştu" başlığı (odak), sipariş başına kart: ödenecek tutar ve son
 * ödeme anı (gün + saat, Türkiye saati; havale talimatıyla aynı biçim, WEB-179 E12), referans kodu (`order_no`), ödeme modeli, durum; "Havale bilgilerini gör" + "Siparişlere git".
 */
const AMOUNTS: readonly OrderAmountKey[] = ['payable', 'koroCollect', 'directToPayee'];

export function PlacedOrders({ orgId, orders }: { orgId: string; orders: readonly OrderDTO[] }) {
  const t = useTranslations('purchases.cart');
  const tStatus = useTranslations('purchases.orderStatuses');
  const tOrder = useTranslations('purchases.order');
  const format = useFormatter();
  const paths = orgPanelPaths('company', orgId).company;
  return (
    <>
      <PanelBaslik>
        {
          <span ref={focusOnMount} tabIndex={-1} className="outline-none">
            {t('placedTitle', { count: orders.length })}
          </span>
        }
      </PanelBaslik>
      {orders.length > 1 ? <p className={ikincilClassName}>{t('splitNote')}</p> : null}
      {orders.map((o) => (
        <YalinKart
          key={o.order_id}
          aria-labelledby={`placed-${o.order_id}`}
          className="flex flex-col gap-3"
        >
          <p className="m-0 panel-govde-kucuk font-semibold text-muted-foreground">
            {t('placedLabel')}
          </p>
          <h2
            id={`placed-${o.order_id}`}
            className="m-0 text-xl leading-7 font-bold tracking-[-0.01em]"
          >
            {o.status === 'awaiting_payment' && o.expires_at && o.payable_amount !== undefined
              ? t('placedSentence', {
                  amount: formatMoney(o.payable_amount, o.currency),
                  date: format.dateTime(new Date(o.expires_at), MOMENT_FORMAT),
                })
              : t('orderNo', { no: o.order_no })}
          </h2>
          <TanimListesi duzen="satir" className="max-w-120">
            <div>
              <dt>{t('referenceCode')}</dt>
              <dd className="tabular-nums">{o.order_no}</dd>
            </div>
            {o.model_code ? (
              <div>
                <dt>{t('modelLabel')}</dt>
                <dd>{t(`modelNames.${o.model_code}`)}</dd>
              </div>
            ) : null}
            <div>
              <dt>{tOrder('status')}</dt>
              <dd>
                <DurumCipi ton={o.status === 'awaiting_payment' ? 'uyari' : 'notr'}>
                  {tStatus(o.status)}
                </DurumCipi>
              </dd>
            </div>
            <OrderAmountItems amounts={o} keys={AMOUNTS} />
          </TanimListesi>
          {o.lines.length > 0 ? (
            <ul aria-label={tOrder('linesTitle')} className="m-0 list-none p-0">
              {o.lines.map((line) => (
                <li key={line.line_id} className={ikincilClassName}>
                  {t('placedLine', { title: line.title_snapshot, quantity: line.quantity })}
                </li>
              ))}
            </ul>
          ) : null}
          <div className="flex flex-wrap gap-3">
            {o.status === 'awaiting_payment' ? (
              <Link
                href={paths.orderPayment(o.order_id)}
                className={buttonVariants({ size: 'sm' })}
              >
                {t('paymentLink')}
              </Link>
            ) : (
              <Link href={paths.order(o.order_id)} className={buttonVariants({ size: 'sm' })}>
                {t('orderLink')}
              </Link>
            )}
            <Link
              href={paths.orders}
              className={buttonVariants({ variant: 'secondary', size: 'sm' })}
            >
              {t('goToOrders')}
            </Link>
          </div>
        </YalinKart>
      ))}
    </>
  );
}
