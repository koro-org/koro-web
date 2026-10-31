'use client';

import { useFormatter, useTranslations } from 'next-intl';

import { LoadMore } from '@/components/load-more';
import { CardList, CardListItem } from '@/components/ui/card-list';
import { EmptyState } from '@/components/ui/empty-state';
import { ORG_PAGE_SIZE } from '@/features/org/list';
import { Link } from '@/i18n/navigation';
import { browseOfferings } from '@/lib/api/generated/endpoints/catalog/catalog';
import type { BrowseOfferingsParams, OfferingCardDTO } from '@/lib/api/generated/model';
import { useCursorPages, type CursorPage } from '@/lib/api/cursor-pages';
import { formatMoney, formatRateBp } from '@/lib/money';
import { orgPanelPaths } from '@/lib/routes';

/**
 * Teklif kataloğu (`browseOfferings`; WEB-013): satıştaki teklifler. Fiyat Go'nun `unit_price_amount`'ı (kuruş, KDV
 * hariç) ve KDV oranı; toplam tutar istemcide hesaplanmaz (sipariş Go'da fiyatlanır). Alıcı ödeme alanı ve komisyon
 * Go yanıtında yoktur. Devam sayfaları istemcide (`useCursorPages`).
 */
export function OfferingListView({
  orgId,
  filter,
  first,
}: {
  orgId: string;
  filter: Omit<BrowseOfferingsParams, 'limit' | 'cursor'>;
  first: CursorPage<OfferingCardDTO>;
}) {
  const t = useTranslations('purchases.catalog');
  const tCat = useTranslations('purchases.categories');
  const format = useFormatter();
  const pages = useCursorPages(first, (cursor) =>
    browseOfferings({ ...filter, limit: ORG_PAGE_SIZE, cursor }),
  );
  const paths = orgPanelPaths('company', orgId);
  if (pages.items.length === 0) return <EmptyState title={t('empty')} />;
  return (
    <>
      <CardList>
        {pages.items.map((o) => (
          <CardListItem key={o.offering_id}>
            <article aria-labelledby={`offering-${o.offering_id}`}>
              <h2 id={`offering-${o.offering_id}`}>
                <Link href={paths.offering(o.offering_id)}>{o.title}</Link>
              </h2>
              <p>
                {o.seller.name} ·{' '}
                {tCat.has(o.service.category as never)
                  ? tCat(o.service.category as never)
                  : o.service.category}
              </p>
              <p>
                {t('unitPrice', {
                  price: formatMoney(o.unit_price_amount, o.currency),
                  vat: formatRateBp(o.vat_rate_bp),
                })}
              </p>
              {o.event ? (
                <p>
                  {t('event', {
                    title: o.event.title,
                    date: format.dateTime(new Date(o.event.starts_at), { dateStyle: 'medium' }),
                  })}
                </p>
              ) : null}
              <p>
                {o.quantity_remaining === null
                  ? t('unlimited')
                  : t('remaining', { count: o.quantity_remaining })}
                {o.sales_end_at
                  ? ` · ${t('salesEnd', { date: format.dateTime(new Date(o.sales_end_at), { dateStyle: 'medium' }) })}`
                  : null}
              </p>
            </article>
          </CardListItem>
        ))}
      </CardList>
      <LoadMore pages={pages} />
    </>
  );
}
