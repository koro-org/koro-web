'use client';

import { useFormatter, useTranslations } from 'next-intl';
import { useState } from 'react';

import { ikincilClassName, panelEtiketClassName } from '@/components/koro/panel/sayfa';
import { YanPanel } from '@/components/koro/panel/yan-panel';
import { buttonVariants } from '@/components/ui/button';
import { fieldClasses } from '@/components/ui/field';
import { SheetTrigger } from '@/components/ui/sheet';
import { Link, usePathname, useRouter } from '@/i18n/navigation';
import { formatMoney } from '@/lib/money';
import { orgPanelPaths } from '@/lib/routes';
import { cn } from '@/lib/utils';

import { canAskRefund, ORDER_PARAM, type RefundOptionView } from '../model';
import { RefundRequestForm } from './refund-request-form';

/**
 * Siparişin kalem seçimi (`listOrderRefundRequests.lines`; WEB-024 → WEB-114 koro-design `iadeler.html` `p5-kalem`):
 * radyo listesi, kalem başına Go'nun talep edilebilir tutarı (`refundable_amount`, kuruş) ve son günü
 * (`request_deadline`); talep açılamayan kalem kapalı, nedeni yazılı (`blocked_reason`), karar bekleyen talebe
 * bağlantı. Seçilen uygun kalemin formu altta (`RefundRequestForm`). İstemci tutar, süre ya da uygunluk hesaplamaz;
 * form yalnız Go'nun `eligible` dediği kalemde ve şirket yöneticisi ipucunda (Q-29: işe alım yalnız görür).
 */
export function RefundOptions({
  orgId,
  orderId,
  currency,
  lines,
  admin,
  initialLineId,
  onCancel,
  onSent,
}: {
  orgId: string;
  orderId: string;
  currency: string;
  lines: readonly RefundOptionView[];
  admin: boolean;
  /** Ön seçili kalem (sipariş ayrıntısından gelindiyse). */
  initialLineId?: string;
  onCancel?: () => void;
  /** Talep gönderildi (form İadeler listesine dönmeden önce; yan panel kapanır). */
  onSent?: () => void;
}) {
  const t = useTranslations('refundRequests.order');
  const tBlocked = useTranslations('refundRequests.blocked');
  const format = useFormatter();
  const paths = orgPanelPaths('company', orgId).company;
  const eligible = lines.filter(canAskRefund);
  const [selected, setSelected] = useState(
    eligible.find((l) => l.order_line_id === initialLineId)?.order_line_id ??
      eligible[0]?.order_line_id,
  );
  if (lines.length === 0) return <p className="m-0">{t('noLines')}</p>;
  const line = eligible.find((l) => l.order_line_id === selected);
  return (
    <div className="flex flex-col gap-4">
      <fieldset className="m-0 flex min-w-0 flex-col gap-2 border-0 p-0">
        <legend className="mb-2 panel-baslik-3">{t('lineLegend')}</legend>
        {lines.map((l) => {
          const open = canAskRefund(l);
          const id = `iade-kalem-${l.order_line_id}`;
          return (
            <div
              key={l.order_line_id}
              className={cn(
                'flex items-start gap-3 rounded-xl px-3 py-2 ring-1 ring-border ring-inset',
                !open && 'opacity-80',
              )}
            >
              <input
                type="radio"
                id={id}
                name="iade-kalem"
                value={l.order_line_id}
                checked={selected === l.order_line_id}
                disabled={!open}
                onChange={() => setSelected(l.order_line_id)}
                className={fieldClasses.choiceInput}
                aria-describedby={`${id}-bilgi`}
              />
              <label htmlFor={id} className="flex min-w-0 flex-col gap-0.5">
                <span className="font-semibold">{l.title}</span>
                <span id={`${id}-bilgi`} className={ikincilClassName}>
                  {open
                    ? l.request_deadline
                      ? t('lineInfo', {
                          amount: formatMoney(l.refundable_amount, currency),
                          date: format.dateTime(new Date(l.request_deadline), {
                            dateStyle: 'long',
                          }),
                        })
                      : t('lineInfoNoDeadline', {
                          amount: formatMoney(l.refundable_amount, currency),
                        })
                    : l.blocked_reason
                      ? tBlocked(l.blocked_reason)
                      : t('lineClosed')}
                </span>
                {l.open_refund_request_id ? (
                  <Link href={paths.refundRequest(l.open_refund_request_id)} className="w-fit">
                    {t('openRequest')}
                  </Link>
                ) : null}
              </label>
            </div>
          );
        })}
      </fieldset>
      {!admin ? (
        <p className={ikincilClassName}>{t('adminOnly')}</p>
      ) : line ? (
        <RefundRequestForm
          key={line.order_line_id}
          orgId={orgId}
          orderId={orderId}
          currency={currency}
          line={line}
          onCancel={onCancel ?? (() => setSelected(undefined))}
          {...(onSent ? { onSent } : {})}
        />
      ) : null}
    </div>
  );
}

export type RefundOrderChoice = { orderId: string; orderNo: string };

/**
 * "İade talebi oluştur" yan paneli (koro-design `iadeler.html` `#…-form`; ayrı rota yok, KP): önce sipariş (son
 * siparişlerden; seçim adrese `?siparis=` olarak yazılır ve sunucu siparişin kalem seçeneklerini okur), sonra kalem ve
 * form. Sipariş ayrıntısından gelindiyse (`?siparis=&kalem=`) panel açık gelir, sipariş ve kalem seçilidir.
 */
export function RefundCreatePanel({
  orgId,
  orders,
  selection,
  admin,
}: {
  orgId: string;
  orders: readonly RefundOrderChoice[];
  selection?: {
    orderId: string;
    orderNo: string;
    currency: string;
    lines: readonly RefundOptionView[];
    lineId?: string;
  };
  admin: boolean;
}) {
  const t = useTranslations('refundRequests.order');
  const router = useRouter();
  const pathname = usePathname();
  const [open, setOpen] = useState(Boolean(selection));
  const close = () => setOpen(false);
  return (
    <YanPanel
      open={open}
      onOpenChange={setOpen}
      title={t('panelTitle')}
      description={t('panelHint')}
      trigger={
        <SheetTrigger asChild>
          <button type="button" className={buttonVariants({ size: 'sm' })}>
            {t('panelTitle')}
          </button>
        </SheetTrigger>
      }
    >
      <div className="flex flex-col gap-1.5">
        <label htmlFor="iade-siparis" className={panelEtiketClassName}>
          {t('order')}
        </label>
        <select
          id="iade-siparis"
          value={selection?.orderId ?? ''}
          onChange={(event) => {
            const value = event.target.value;
            router.replace(value ? `${pathname}?${ORDER_PARAM}=${value}` : pathname, {
              scroll: false,
            });
          }}
          className={cn(fieldClasses.control, 'rounded-[10px]')}
        >
          <option value="">{t('chooseOrder')}</option>
          {selection && !orders.some((o) => o.orderId === selection.orderId) ? (
            <option value={selection.orderId}>{selection.orderNo}</option>
          ) : null}
          {orders.map((o) => (
            <option key={o.orderId} value={o.orderId}>
              {o.orderNo}
            </option>
          ))}
        </select>
      </div>
      {selection ? (
        <RefundOptions
          key={selection.orderId}
          orgId={orgId}
          orderId={selection.orderId}
          currency={selection.currency}
          lines={selection.lines}
          admin={admin}
          onCancel={close}
          onSent={close}
          {...(selection.lineId ? { initialLineId: selection.lineId } : {})}
        />
      ) : null}
    </YanPanel>
  );
}
