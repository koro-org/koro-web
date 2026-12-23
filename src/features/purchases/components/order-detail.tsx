import { CheckIcon } from 'lucide-react';
import { useFormatter, useTranslations } from 'next-intl';
import type { ReactNode } from 'react';

import {
  cumleSinifi,
  DurumCipi,
  type DurumTonu,
  Ikincil,
  KartEtiketi,
  PanelBant,
  YalinKart,
  Vurgu,
} from '@/components/koro/panel/panel-p2';
import { baglantiClassName } from '@/components/koro/panel/sayfa';
import { Button, buttonVariants } from '@/components/ui/button';
import { DescriptionList } from '@/components/ui/description-list';
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  TableRowHeader,
} from '@/components/ui/table';
import { offersRefundRequest } from '@/features/refund-requests/model';
import { Link } from '@/i18n/navigation';
import type { OrderDTO, OrderLineDTO } from '@/lib/api/generated/model';
import { formatMoney } from '@/lib/money';
import { cn } from '@/lib/utils';

import { MOMENT_FORMAT } from '../moments';
import { DroppedLineNote, type OrderAmountKey, OrderAmountItems } from './amounts';
import { EvidenceDownload } from './order-actions';
import { CancelOrderDialog, ConfirmLineDialog, DisputeLineDialog } from './order-dialogs';

/**
 * Sipariş ayrıntısı (`getOrder`, alıcı görünümü; WEB-013, WEB-113 prototip P2 `siparis.html`): zaman çizelgesi (5
 * adım + itiraz yan dalı), "Sıradaki adım" (havale, teslim onayı/itirazı, sonuç), kalemler tablosu (teslim çipi simge +
 * yazı, kanıt çipi + İndir) ve sağda özet (tutar, sipariş, fatura bilgisi, satıcı, iade). Tutarlar Go'nun alanlarıdır;
 * istemci toplamaz (`lib/money.ts` yalnız biçimler). Sipariş banka bilgisi taşımaz (BE-127): havale talimatı ayrı
 * sayfada (`getOrderPaymentInstructions`; Go her hesap erişimini denetler). Eylemler yönetici ipucuyla; karar Go'nun.
 */
const AMOUNTS: readonly OrderAmountKey[] = [
  'subtotal',
  'vat',
  'vatWithheld',
  'buyerFee',
  'payable',
  'koroCollect',
  'directToPayee',
  'paid',
  'refunded',
];

const SIPARIS_TONU: Partial<Record<OrderDTO['status'], DurumTonu>> = {
  awaiting_payment: 'uyari',
  in_fulfilment: 'vurgu',
  disputed: 'hata',
  completed: 'basari',
};

/** Siparişin 5 adımlı çizelgesindeki yeri (1 Ödeme bekliyor … 5 Kapandı). */
const ADIM: Record<OrderDTO['status'], number> = {
  awaiting_payment: 1,
  expired: 1,
  cancelled: 1,
  paid: 2,
  in_fulfilment: 3,
  disputed: 3,
  completed: 5,
  partially_refunded: 5,
  refunded: 5,
};

/** Go'nun kuruş alanı → biçimli tutar; alan yoksa "—" (tutar uydurulmaz). */
const para = (value: number | undefined, currency: string) =>
  value === undefined ? '—' : formatMoney(value, currency);

const ADIM_ADLARI = ['awaitingPayment', 'paid', 'delivering', 'delivered', 'closed'] as const;

/** Kapanmış satırda da teslim bildirimi kalabilir. Açık iş bilgisi yoksa yalnız durum gösterilir. */
function awaitingConfirmation(line: OrderLineDTO) {
  return (
    line.fulfillment_status === 'marked' && !line.dropped_at && line.awaiting_confirmation === true
  );
}

export function OrderStatusChip({ status }: { status: OrderDTO['status'] }) {
  const t = useTranslations('purchases.orderStatuses');
  return <DurumCipi ton={SIPARIS_TONU[status] ?? 'notr'}>{t(status)}</DurumCipi>;
}

function Cizelge({ order: o }: { order: OrderDTO }) {
  const t = useTranslations('purchases.order.timeline');
  const adim =
    o.status === 'in_fulfilment' && o.lines.some(awaitingConfirmation) ? 4 : ADIM[o.status];
  const disputed =
    o.status === 'disputed' || o.lines.some((l) => l.fulfillment_status === 'disputed');
  return (
    <YalinKart aria-labelledby="siparis-durum">
      <div className="flex flex-wrap justify-between gap-2">
        <KartEtiketi id="siparis-durum">{t('label')}</KartEtiketi>
        <Ikincil>{t('step', { step: adim, total: ADIM_ADLARI.length })}</Ikincil>
      </div>
      <ol
        aria-labelledby="siparis-durum"
        className="m-0 grid list-none grid-cols-1 p-0 sm:grid-cols-5 sm:gap-2"
      >
        {ADIM_ADLARI.map((ad, i) => {
          const n = i + 1;
          const hal = n < adim ? 'tamam' : n === adim ? 'mevcut' : 'sirada';
          return (
            <li
              key={ad}
              aria-current={hal === 'mevcut' ? 'step' : undefined}
              className={cn(
                'relative flex min-h-11 flex-row items-center gap-3 text-[13px] leading-[18px] text-muted-foreground sm:flex-col sm:gap-2 sm:text-center',
                'before:absolute before:bg-border max-sm:before:-top-[22px] max-sm:before:left-[15px] max-sm:before:h-[22px] max-sm:before:w-0.5 sm:before:top-[15px] sm:before:right-[calc(50%+20px)] sm:before:h-0.5 sm:before:w-[calc(100%-40px)] first:before:hidden',
                hal === 'mevcut' && 'font-bold text-foreground',
              )}
            >
              <span
                className={cn(
                  'relative z-10 inline-flex size-8 shrink-0 items-center justify-center rounded-full text-sm font-bold tabular-nums',
                  hal === 'tamam' && 'bg-koro-mor text-koro-mor-ustu',
                  hal === 'mevcut' && 'bg-koro-limon text-koro-limon-ustu',
                  hal === 'sirada' && 'bg-card text-foreground ring-2 ring-input ring-inset',
                )}
              >
                {hal === 'tamam' ? <CheckIcon aria-hidden="true" className="size-4" /> : n}
              </span>
              <span>{t(ad)}</span>
            </li>
          );
        })}
      </ol>
      {disputed ? (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-t pt-3">
          <DurumCipi ton="hata">{t('disputed')}</DurumCipi>
          <Ikincil>{t('disputedNote')}</Ikincil>
        </div>
      ) : null}
    </YalinKart>
  );
}

function Siradaki({
  order: o,
  admin,
  suspended,
  paymentHref,
  offeringsHref,
}: {
  order: OrderDTO;
  admin: boolean;
  suspended: boolean;
  paymentHref: string;
  offeringsHref: string;
}) {
  const t = useTranslations('purchases.order.next');
  const dialogs = useTranslations('purchases.order.dialogs');
  const payment = useTranslations('purchases.payment');
  const format = useFormatter();
  const gun = (iso: string) =>
    format.dateTime(new Date(iso), { dateStyle: 'long', timeZone: 'Europe/Istanbul' });
  const kart = (cumle: string, alt?: string, eylem?: ReactNode, ek?: ReactNode) => (
    <YalinKart aria-labelledby="siparis-siradaki">
      <KartEtiketi>{t('label')}</KartEtiketi>
      <h2 id="siparis-siradaki" className={cumleSinifi}>
        {cumle}
      </h2>
      {alt ? <Ikincil>{alt}</Ikincil> : null}
      {ek}
      {eylem ? <div className="flex flex-wrap gap-3 pt-2">{eylem}</div> : null}
    </YalinKart>
  );
  if (o.status === 'awaiting_payment') {
    return kart(
      t('pay', {
        amount: para(o.payable_amount ?? o.total_amount, o.currency),
        date: o.expires_at ? format.dateTime(new Date(o.expires_at), MOMENT_FORMAT) : '—',
      }),
      undefined,
      <>
        <Link href={paymentHref} className={buttonVariants()}>
          {t('paymentInfo')}
        </Link>
        {admin ? <CancelOrderDialog orderId={o.order_id} /> : null}
      </>,
      o.direct_payments_status === 'unavailable' ? (
        <PanelBant ton="uyari">{payment('sellerAccountInvalid')}</PanelBant>
      ) : null,
    );
  }
  if (o.status === 'expired') {
    return kart(
      t('expired'),
      t('expiredNote'),
      <Link href={offeringsHref} className={buttonVariants()}>
        {t('offerings')}
      </Link>,
    );
  }
  const marked = o.lines.filter(awaitingConfirmation);
  if (marked.length > 0) {
    return (
      <YalinKart aria-labelledby="siparis-siradaki">
        <KartEtiketi>{t('label')}</KartEtiketi>
        <h2 id="siparis-siradaki" className={cumleSinifi}>
          {t.rich('awaiting', {
            count: marked.length,
            n: (chunks) => <Vurgu>{chunks}</Vurgu>,
          })}
        </h2>
        {o.status === 'disputed' ? <Ikincil>{t('disputeOpen')}</Ikincil> : null}
        <ul className="m-0 flex list-none flex-col p-0">
          {marked.map((line) => {
            const rejected = line.fulfillment_evidence_file_state === 'rejected';
            return (
              <li
                key={line.line_id}
                id={`onay-${line.line_id}`}
                className="flex scroll-mt-24 flex-wrap items-center justify-between gap-x-5 gap-y-3 border-t py-4 target:bg-muted"
              >
                <div className="min-w-0 flex-[1_1_240px]">
                  <p className="m-0 text-base leading-6 font-semibold">{line.title_snapshot}</p>
                  <Ikincil>{line.seller.name}</Ikincil>
                  {line.dispute_window_ends_at ? (
                    <Ikincil>
                      {t('disputeUntil', { date: gun(line.dispute_window_ends_at) })}
                      {rejected ? ` · ${t('evidenceRejected')}` : ''}
                    </Ikincil>
                  ) : null}
                </div>
                {admin ? (
                  <div className="flex flex-wrap gap-2">
                    {rejected ? null : suspended ? (
                      <Button disabled>{dialogs('confirm')}</Button>
                    ) : (
                      <ConfirmLineDialog lineId={line.line_id} title={line.title_snapshot} />
                    )}
                    <DisputeLineDialog lineId={line.line_id} title={line.title_snapshot} />
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      </YalinKart>
    );
  }
  if (o.status === 'completed') return kart(t('completed'), t('completedNote'));
  if (o.status === 'disputed') return kart(t('disputed'), t('disputedNote'));
  return null;
}

const TESLIM: Record<
  OrderLineDTO['fulfillment_status'],
  { ton: DurumTonu; simge: 'saat' | 'bilgi' | 'onay' | 'uyari' | 'eksi' }
> = {
  not_applicable: { ton: 'notr', simge: 'eksi' },
  pending: { ton: 'notr', simge: 'saat' },
  marked: { ton: 'uyari', simge: 'bilgi' },
  fulfilled: { ton: 'basari', simge: 'onay' },
  disputed: { ton: 'hata', simge: 'uyari' },
  cancelled: { ton: 'notr', simge: 'eksi' },
};

function Kanit({ line, admin }: { line: OrderLineDTO; admin: boolean }) {
  const t = useTranslations('purchases.order.evidenceStates');
  if (!line.has_fulfillment_evidence) {
    return (
      <DurumCipi ton="notr" simge="eksi">
        {t('none')}
      </DurumCipi>
    );
  }
  const state = line.fulfillment_evidence_file_state ?? 'clean';
  if (state === 'rejected') {
    return (
      <DurumCipi ton="hata" simge="uyari">
        {t('rejected')}
      </DurumCipi>
    );
  }
  if (state === 'pending') {
    return (
      <DurumCipi ton="notr" simge="saat">
        {t('pending')}
      </DurumCipi>
    );
  }
  return (
    <span className="flex flex-wrap items-center gap-2">
      <DurumCipi ton="basari" simge="onay">
        {t('clean')}
      </DurumCipi>
      {admin ? <EvidenceDownload lineId={line.line_id} compact /> : null}
    </span>
  );
}

function Kalemler({ order: o, admin }: { order: OrderDTO; admin: boolean }) {
  const t = useTranslations('purchases.order');
  const tTeslim = useTranslations('company.insights.teslimDurumu');
  const format = useFormatter();
  const s = 'columns' as const;
  return (
    <section aria-labelledby="siparis-kalemler" className="flex flex-col gap-3">
      <h2 id="siparis-kalemler" className="m-0 panel-baslik-2">
        {t('linesTitle')}
      </h2>
      <Table>
        <TableCaption className="sr-only">{t('linesTitle')}</TableCaption>
        <TableHead>
          <tr>
            <TableHeader scope="col">{t(`${s}.package`)}</TableHeader>
            <TableHeader scope="col" className="text-end">
              {t(`${s}.quantity`)}
            </TableHeader>
            <TableHeader scope="col" className="text-end">
              {t(`${s}.amount`)}
            </TableHeader>
            <TableHeader scope="col">{t(`${s}.fulfillment`)}</TableHeader>
            <TableHeader scope="col">{t(`${s}.evidence`)}</TableHeader>
          </tr>
        </TableHead>
        <TableBody>
          {o.lines.map((line) => {
            const f = TESLIM[line.fulfillment_status];
            const reported = line.fulfillment_status === 'marked' && !awaitingConfirmation(line);
            return (
              <TableRow
                key={line.line_id}
                id={`kalem-${line.line_id}`}
                className="scroll-mt-24 target:bg-muted"
              >
                <TableRowHeader>
                  <span className="flex flex-col">
                    <span>{line.title_snapshot}</span>
                    <span className="panel-govde-kucuk font-normal text-muted-foreground">
                      {line.seller.name}
                    </span>
                  </span>
                </TableRowHeader>
                <TableCell
                  label={t(`${s}.quantity`)}
                  className="whitespace-nowrap tabular-nums md:text-end"
                >
                  {format.number(line.quantity)}
                </TableCell>
                <TableCell
                  label={t(`${s}.amount`)}
                  className="tabular-nums md:text-end md:whitespace-nowrap"
                >
                  {formatMoney(line.payable_amount, o.currency)}
                </TableCell>
                <TableCell label={t(`${s}.fulfillment`)}>
                  <span className="flex flex-col items-start gap-1">
                    {reported ? (
                      <DurumCipi>{t('fulfillment.reported')}</DurumCipi>
                    ) : (
                      <DurumCipi ton={f.ton} simge={f.simge}>
                        {line.fulfillment_status === 'not_applicable'
                          ? t('fulfillment.not_applicable')
                          : tTeslim(line.fulfillment_status)}
                      </DurumCipi>
                    )}
                    {line.dropped_at ? <DroppedLineNote at={line.dropped_at} view="buyer" /> : null}
                  </span>
                </TableCell>
                <TableCell label={t(`${s}.evidence`)}>
                  <Kanit line={line} admin={admin} />
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </section>
  );
}

function Ozet({ order: o, refundHref }: { order: OrderDTO; refundHref: string }) {
  const t = useTranslations('purchases.order');
  const format = useFormatter();
  const sellers = [...new Set(o.lines.map((l) => l.seller.name))];
  const bolum = 'flex flex-col gap-2 [&+&]:border-t [&+&]:pt-4';
  const baslik = 'm-0 panel-baslik-3';
  return (
    <aside
      aria-label={t('summary.label')}
      className="flex flex-col gap-5 rounded-2xl px-6 py-5 ring-1 ring-border ring-inset"
    >
      <section className={bolum} aria-labelledby="ozet-tutar">
        <h2 id="ozet-tutar" className={baslik}>
          {t('summary.amount')}
        </h2>
        <p className="m-0 panel-sayi">{para(o.total_amount, o.currency)}</p>
        <Ikincil>{t('summary.amountNote')}</Ikincil>
        <DescriptionList className="mt-2 mb-0 grid-cols-[minmax(0,1fr)_auto] gap-y-2 panel-govde-kucuk sm:grid-cols-[minmax(0,1fr)_auto] [&_dd]:mb-0 [&_dd]:text-end">
          <OrderAmountItems amounts={o} keys={AMOUNTS} />
        </DescriptionList>
      </section>
      <section className={bolum} aria-labelledby="ozet-siparis">
        <h2 id="ozet-siparis" className={baslik}>
          {t('summary.order')}
        </h2>
        <dl className="m-0 flex flex-col gap-3">
          <div className="flex flex-col gap-0.5">
            <dt className="panel-govde-kucuk font-normal text-muted-foreground">
              {t('reference')}
            </dt>
            <dd className="m-0 font-medium">{o.order_no}</dd>
          </div>
          <div className="flex flex-col gap-0.5">
            <dt className="panel-govde-kucuk font-normal text-muted-foreground">
              {t('dates.placedAt')}
            </dt>
            <dd className="m-0 font-medium">
              {format.dateTime(new Date(o.placed_at), {
                dateStyle: 'long',
                timeZone: 'Europe/Istanbul',
              })}
            </dd>
          </div>
          <div className="flex flex-col items-start gap-0.5">
            <dt className="panel-govde-kucuk font-normal text-muted-foreground">{t('status')}</dt>
            <dd className="m-0">
              <OrderStatusChip status={o.status} />
            </dd>
          </div>
        </dl>
      </section>
      {o.buyer_snapshot ? (
        <section className={bolum} aria-labelledby="ozet-fatura">
          <h2 id="ozet-fatura" className={baslik}>
            {t('buyerTitle')}
          </h2>
          <p className="m-0">{o.buyer_snapshot.title}</p>
          {o.buyer_snapshot.tax_office || o.buyer_snapshot.tax_no ? (
            <Ikincil>
              {[o.buyer_snapshot.tax_office, o.buyer_snapshot.tax_no].filter(Boolean).join(' · ')}
            </Ikincil>
          ) : null}
        </section>
      ) : null}
      <section className={bolum} aria-labelledby="ozet-satici">
        <h2 id="ozet-satici" className={baslik}>
          {t('line.seller')}
        </h2>
        <ul className="m-0 flex list-none flex-col gap-1 p-0">
          {sellers.map((name) => (
            <li key={name}>{name}</li>
          ))}
        </ul>
      </section>
      {offersRefundRequest(o.status) ? (
        <section className={bolum} aria-labelledby="ozet-iade">
          <h2 id="ozet-iade" className={baslik}>
            {t('summary.refund')}
          </h2>
          <p className="m-0">
            <Link href={refundHref} className={baglantiClassName}>
              {t('summary.refundLink')}
            </Link>
          </p>
        </section>
      ) : null}
    </aside>
  );
}

export function OrderDetail({
  order,
  admin,
  suspended,
  paymentHref,
  refundHref,
  offeringsHref,
}: {
  order: OrderDTO;
  admin: boolean;
  suspended: boolean;
  paymentHref: string;
  refundHref: string;
  offeringsHref: string;
}) {
  return (
    <div className="grid items-start gap-6 min-[1100px]:grid-cols-[minmax(0,1fr)_280px]">
      <div className="flex min-w-0 flex-col gap-6">
        <Cizelge order={order} />
        <Siradaki
          order={order}
          admin={admin}
          suspended={suspended}
          paymentHref={paymentHref}
          offeringsHref={offeringsHref}
        />
        <Kalemler order={order} admin={admin} />
      </div>
      <Ozet order={order} refundHref={refundHref} />
    </div>
  );
}
