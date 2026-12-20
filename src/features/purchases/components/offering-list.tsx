'use client';

import { useFormatter, useTimeZone, useTranslations } from 'next-intl';

import { BosDurum } from '@/components/koro/bos-durum';
import { DurumCipi } from '@/components/koro/panel/panel-p2';
import { FiltreBos, ikincilClassName } from '@/components/koro/panel/sayfa';
import { TakvimYapragi } from '@/components/koro/takvim-yapragi';
import { LoadMore } from '@/components/load-more';
import { buttonVariants } from '@/components/ui/button';
import { ORG_PAGE_SIZE } from '@/features/org/list';
import { Link } from '@/i18n/navigation';
import { browseOfferings } from '@/lib/api/generated/endpoints/catalog/catalog';
import type { BrowseOfferingsParams, OfferingCardDTO } from '@/lib/api/generated/model';
import { useCursorPages, type CursorPage } from '@/lib/api/cursor-pages';
import { formatMoney, formatRateBp } from '@/lib/money';
import { orgPanelPaths } from '@/lib/routes';

/**
 * Paket kataloğu (`browseOfferings`; WEB-013 → WEB-114 koro-design `paketler.html` `p4-izgara`): kart ızgarası.
 * Kartta etkinlik (küçük takvim yaprağı + ad), paket adı (kartın tamamı bağlantı), satıcı · tür, fiyat (Go'nun
 * `unit_price_amount`'ı, KDV hariç + oran), kalan adet çipi ve satış bitişi. Toplam istemcide hesaplanmaz. Boş:
 * filtre varsa "Bu filtrelere uyan paket yok." + temizle, yoksa "Şu an satışta paket yok." Devam sayfaları istemcide.
 */
export function OfferingListView({
  orgId,
  filter,
  first,
  filtered,
  clearHref,
}: {
  orgId: string;
  filter: Omit<BrowseOfferingsParams, 'limit' | 'cursor'>;
  first: CursorPage<OfferingCardDTO>;
  filtered: boolean;
  clearHref: string;
}) {
  const t = useTranslations('purchases.catalog');
  const pages = useCursorPages(first, (cursor) =>
    browseOfferings({ ...filter, limit: ORG_PAGE_SIZE, cursor }),
  );
  const paths = orgPanelPaths('company', orgId);
  if (pages.items.length === 0) {
    return filtered ? (
      <FiltreBos title={t('filterEmpty')} clearHref={clearHref} />
    ) : (
      <BosDurum
        kind="start"
        title={t('empty')}
        description={t('emptyBody')}
        action={
          <Link href={paths.company.entitlements} className={buttonVariants({ size: 'sm' })}>
            {t('emptyAction')}
          </Link>
        }
      />
    );
  }
  return (
    <>
      <ul className="m-0 grid list-none grid-cols-[repeat(auto-fill,minmax(min(280px,100%),1fr))] gap-4 p-0">
        {pages.items.map((o) => (
          <li key={o.offering_id} className="min-w-0">
            <PaketKarti offering={o} href={paths.offering(o.offering_id)} />
          </li>
        ))}
      </ul>
      <LoadMore pages={pages} />
    </>
  );
}

function PaketKarti({ offering: o, href }: { offering: OfferingCardDTO; href: string }) {
  const t = useTranslations('purchases.catalog');
  const format = useFormatter();
  const timeZone = useTimeZone() ?? 'Europe/Istanbul';
  const soldOut = o.quantity_remaining === 0;
  return (
    <article className="relative flex h-full flex-col gap-2 rounded-2xl bg-card px-6 py-5 ring-1 ring-border ring-inset transition-shadow hover:ring-[1.5px] hover:ring-input has-[a:focus-visible]:outline-3 has-[a:focus-visible]:outline-offset-2 has-[a:focus-visible]:outline-ring">
      {o.event ? (
        <div className="flex items-center gap-3">
          <TakvimYapragi date={o.event.starts_at} timeZone={timeZone} size="xs" />
          <p className={ikincilClassName}>{o.event.title}</p>
        </div>
      ) : null}
      <h2 className="m-0 panel-baslik-2">
        <Link
          href={href}
          className="inline-flex min-h-9 items-center text-foreground no-underline outline-none after:absolute after:inset-0 after:rounded-2xl after:content-[''] hover:text-primary"
        >
          {o.title}
        </Link>
      </h2>
      <p className={ikincilClassName}>
        {t('seller', { name: o.seller.name, kind: o.seller.kind })}
      </p>
      <p className="m-0 mt-2 flex flex-col text-2xl leading-8 font-bold tracking-[-0.02em] tabular-nums">
        {formatMoney(o.unit_price_amount, o.currency)}
        <span className={ikincilClassName}>
          {t('vatNote', { vat: formatRateBp(o.vat_rate_bp) })}
        </span>
      </p>
      <p className={ikincilClassName}>{t('feePreview')}</p>
      <p className="m-0 mt-auto flex flex-col items-start gap-2 pt-3">
        <DurumCipi ton={soldOut ? 'notr' : 'vurgu'}>
          {o.quantity_remaining === null
            ? t('unlimited')
            : soldOut
              ? t('soldOut')
              : t('remaining', { count: o.quantity_remaining })}
        </DurumCipi>
        {o.sales_end_at ? (
          <span className={ikincilClassName}>
            {t('salesEnd', {
              date: format.dateTime(new Date(o.sales_end_at), { dateStyle: 'long', timeZone }),
            })}
          </span>
        ) : null}
      </p>
    </article>
  );
}
