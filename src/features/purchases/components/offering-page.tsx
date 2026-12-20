import { CheckIcon } from 'lucide-react';
import { useFormatter, useTimeZone, useTranslations } from 'next-intl';

import {
  BolumBasligi,
  ikincilClassName,
  panelKartClassName,
  TanimListesi,
} from '@/components/koro/panel/sayfa';
import { TakvimYapragi } from '@/components/koro/takvim-yapragi';
import { RichText } from '@/features/events/components/rich-text';
import { toRichBlocks } from '@/features/events/rich-text';
import type { OfferingDTO } from '@/lib/api/generated/model';
import { formatMoney, formatRateBp } from '@/lib/money';
import { cn } from '@/lib/utils';

import { MOMENT_FORMAT } from '../moments';
import { AddToCart } from './add-to-cart';

/**
 * Paket ayrıntısının sol sütunu (koro-design `paket.html` `p4-detay__sol`; WEB-114): "Ne alınıyor" (Go'nun
 * `deliverables`'ı, onay simgeli), "Açıklama" (`description_json`), "Etkinlik ve kulüp" (küçük takvim yaprağı,
 * etkinlik adı ve tarihi; satıcı + tür, teslim son tarihi). Sunucu bileşeni.
 */
export function OfferingSummary({ offering }: { offering: OfferingDTO }) {
  const t = useTranslations('purchases.offering');
  const tCatalog = useTranslations('purchases.catalog');
  const format = useFormatter();
  const timeZone = useTimeZone() ?? 'Europe/Istanbul';
  const date = (iso: string) => format.dateTime(new Date(iso), { dateStyle: 'long', timeZone });
  const blocks = toRichBlocks(offering.description_json);
  return (
    <div className="flex min-w-0 flex-col gap-6">
      {offering.deliverables.length > 0 ? (
        <section aria-labelledby="paket-ne" className="flex flex-col gap-3">
          <BolumBasligi id="paket-ne">{t('deliverables')}</BolumBasligi>
          <ul className="m-0 flex list-none flex-col gap-2 p-0">
            {offering.deliverables.map((d) => (
              <li key={d.key} className="flex items-center gap-3">
                <CheckIcon aria-hidden="true" className="size-4 shrink-0 text-primary" />
                {d.label}
              </li>
            ))}
          </ul>
        </section>
      ) : blocks.length === 0 ? (
        <p className={ikincilClassName}>{t('noScope')}</p>
      ) : null}
      {blocks.length > 0 ? (
        <section aria-labelledby="paket-aciklama" className="flex flex-col gap-3">
          <BolumBasligi id="paket-aciklama">{t('description')}</BolumBasligi>
          <RichText blocks={blocks} />
        </section>
      ) : null}
      <section aria-labelledby="paket-etkinlik" className="flex flex-col gap-3">
        <BolumBasligi id="paket-etkinlik">{t('eventAndSeller')}</BolumBasligi>
        {offering.event ? (
          <div className="flex items-center gap-3">
            <TakvimYapragi date={offering.event.starts_at} timeZone={timeZone} size="xs" />
            <span className="flex min-w-0 flex-col">
              <span className="font-semibold">{offering.event.title}</span>
              <span className={ikincilClassName}>{date(offering.event.starts_at)}</span>
            </span>
          </div>
        ) : null}
        <TanimListesi>
          <div>
            <dt>{t('seller')}</dt>
            <dd>
              {offering.seller.name}
              <span className={ikincilClassName}>
                {tCatalog('sellerKind', { kind: offering.seller.kind })}
              </span>
            </dd>
          </div>
          <div>
            <dt>{t('fulfilBy')}</dt>
            <dd>{offering.fulfil_by ? date(offering.fulfil_by) : t('noDeadline')}</dd>
          </div>
        </TanimListesi>
      </section>
    </div>
  );
}

/**
 * Sağ kart (`p4-detay__sag`): birim fiyat (Go'nun kuruşu), KDV oranı, kalan adet ve satış bitişi (gün + saat, WEB-179)
 * tek cümlede; ardından alıcı hizmet bedeli satırı (WEB-179): Go birim başına tahmini bedeli döndürdüyse tutar. Go bu
 * alanı yalnız komisyon alıcıya yansıyorsa verir ve satıcının yöneticisine hiç vermez (`approval` bloğu onlarda var):
 * satıştaki pakette alıcı görünümünde alan yoksa "bu pakette alıcı hizmet bedeli yok", öteki durumlarda bedelin sepette
 * hesaplanacağı yazar. Yönetici ipucunda `AddToCart`, recruiter'a "Satın alma yöneticilere açık."; altında "sepete
 * eklemek sipariş değildir" notu. Toplam istemcide hesaplanmaz (sepette Go önizlemesi).
 */
export function OfferingPurchase({
  offering,
  orgId,
  userId,
  admin,
  closedReason,
}: {
  offering: OfferingDTO;
  orgId: string;
  userId: string;
  admin: boolean;
  closedReason?: string;
}) {
  const t = useTranslations('purchases.offering');
  const tCatalog = useTranslations('purchases.catalog');
  const format = useFormatter();
  const remaining =
    offering.quantity_remaining === null
      ? tCatalog('unlimited')
      : offering.quantity_remaining === 0
        ? tCatalog('soldOut')
        : tCatalog('remaining', { count: offering.quantity_remaining });
  return (
    <aside
      aria-label={t('purchaseLabel')}
      className={cn(
        panelKartClassName,
        'flex flex-col gap-3 min-[1100px]:sticky min-[1100px]:top-20',
      )}
    >
      <p className="m-0 text-[28px] leading-[34px] font-bold tracking-[-0.02em] tabular-nums">
        {formatMoney(offering.unit_price_amount, offering.currency)}
      </p>
      <p className={ikincilClassName}>
        {t('priceNote', {
          vat: formatRateBp(offering.vat_rate_bp),
          remaining,
          end: offering.sales_end_at
            ? format.dateTime(new Date(offering.sales_end_at), MOMENT_FORMAT)
            : 'none',
        })}
      </p>
      <p className={ikincilClassName}>
        {offering.buyer_fee_amount !== undefined
          ? t('buyerFee', { amount: formatMoney(offering.buyer_fee_amount, offering.currency) })
          : offering.status === 'active' && !offering.approval
            ? t('noBuyerFee')
            : t('feeLater')}
      </p>
      {admin ? (
        <AddToCart
          orgId={orgId}
          userId={userId}
          offeringId={offering.offering_id}
          title={offering.title}
          {...(offering.per_buyer_limit ? { perBuyerLimit: offering.per_buyer_limit } : {})}
          {...(closedReason ? { closedReason } : {})}
        />
      ) : (
        <p className="m-0 panel-govde">{t('adminOnly')}</p>
      )}
      <p className={ikincilClassName}>{t('cartNote')}</p>
    </aside>
  );
}
