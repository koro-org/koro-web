import { XIcon } from 'lucide-react';
import { getTranslations } from 'next-intl/server';

import { DurumCipi, PanelBaslik, PanelSayfa } from '@/components/koro/panel/panel-p2';
import { BolumBasligi, YoneticiyeAcik } from '@/components/koro/panel/sayfa';
import { buttonVariants } from '@/components/ui/button';
import { LinkTabs } from '@/components/ui/link-tabs';
import { todayIn } from '@/features/audit/filters';
import { DonemCipiMetni } from '@/features/company/insights/period';
import { companyTitle } from '@/features/company/metadata';
import { companyAdminHint } from '@/features/company/roles';
import { fetchMine } from '@/features/me/server/fetch';
import {
  enumParam,
  EVENT_PARAM,
  filterQuery,
  idParam,
  ORG_PAGE_SIZE,
  type SearchParams,
  STATUS_PARAM,
} from '@/features/org/list';
import { openOrgPage, type OrgRouteParams } from '@/features/org/server/context';
import { guardOrgPage } from '@/features/org/server/guard';
import { DeliveryListView } from '@/features/purchases/components/delivery-list';
import { OrderListView } from '@/features/purchases/components/order-list';
import { DELIVERY_PARAM, DELIVERY_STATUSES, deliveryHref } from '@/features/purchases/delivery';
import { ORDER_TAB_KEYS, ORDER_TABS } from '@/features/purchases/params';
import { statsRange } from '@/features/stats/range';
import { Link } from '@/i18n/navigation';
import { getGetEventUrl, type getEventResponse } from '@/lib/api/generated/endpoints/events/events';
import {
  getListOrgOrdersUrl,
  getListOrgPurchaseLinesUrl,
  type listOrgOrdersResponse,
  type listOrgPurchaseLinesResponse,
} from '@/lib/api/generated/endpoints/orders/orders';

export const generateMetadata = companyTitle('orders');

/** Durum sekmeleri (koro-design `siparisler.html`): Tümü · Ödeme bekliyor · Teslim sürüyor · Tamamlandı · İade ve itiraz. */
const TABS = [undefined, ...ORDER_TAB_KEYS];

const withQuery = (path: string, query: Record<string, string>) => {
  const search = new URLSearchParams(query).toString();
  return search ? `${path}?${search}` : path;
};

/**
 * Şirketin siparişleri (WEB-013 `listOrgOrders` → WEB-114 koro-design `siparisler.html`): durum sekmeleri ve tablo.
 * Etkinlik süzgeci (BE-199, WEB-086) sponsorluk sonuçlarındaki etkinlik satırından gelir (`?etkinlik=<id>`, sekmesi
 * yok): "Etkinlik: <ad>" çipi + "Filtreyi kaldır"; sekmeler onu korur. İmleç adreste değil. Recruiter'a "yalnız
 * yöneticilere açık" ekranı (satın alma ekranları; Go zaten 403 döner). Başlıkta "Teslim bekleyen kalemler" listesine
 * bağlantı var (WEB-196, E51; tarihsiz: bütün açık kalemler), bekleyenler menüsündeki dönemli satır da kalır.
 */
export default async function Page({
  params,
  searchParams,
}: OrgRouteParams & { searchParams: Promise<SearchParams> }) {
  const ctx = await openOrgPage(params, 'company');
  return guardOrgPage(async () => {
    const t = await getTranslations('purchases.orders');
    if (!companyAdminHint(ctx.role)) {
      return (
        <main id="main">
          <PanelSayfa genis>
            <YoneticiyeAcik page={t('title')} homeHref={ctx.paths.home} />
          </PanelSayfa>
        </main>
      );
    }
    const search = await searchParams;
    const path = ctx.paths.company.orders;
    // Teslim kartı sipariş durumunu değil, belirli bir dönemin kalemlerini sayar.
    // Yapılacaklar'dan gelen bağlantıda dönem yoktur.
    const delivery = enumParam(search, DELIVERY_PARAM, DELIVERY_STATUSES);
    if (delivery) {
      const { query, invalid } = statsRange(search, todayIn(new Date()));
      const range = query.from && query.to ? { from: query.from, to: query.to } : undefined;
      const filter = { fulfillment_status: delivery, ...range };
      const invalidRange = invalid || Boolean(query.from) !== Boolean(query.to);
      const first = invalidRange
        ? null
        : await fetchMine<listOrgPurchaseLinesResponse>(
            getListOrgPurchaseLinesUrl(ctx.orgId, { ...filter, limit: ORG_PAGE_SIZE }),
          );
      return (
        <main id="main">
          <PanelSayfa genis>
            <PanelBaslik
              sag={
                <>
                  {range ? <DonemCipiMetni period="ozel" range={range} /> : null}
                  <Link
                    href={path}
                    className={buttonVariants({ variant: 'secondary', size: 'sm' })}
                  >
                    {t('delivery.allOrders')}
                  </Link>
                </>
              }
            >
              {t(`delivery.${delivery}`)}
            </PanelBaslik>
            <BolumBasligi>{t(`delivery.${delivery}`)}</BolumBasligi>
            {first ? (
              <DeliveryListView orgId={ctx.orgId} filter={filter} first={first} />
            ) : (
              <p role="alert">{t('delivery.invalidRange')}</p>
            )}
          </PanelSayfa>
        </main>
      );
    }
    const tab = enumParam(search, STATUS_PARAM, ORDER_TAB_KEYS);
    const eventId = idParam(search, EVENT_PARAM);
    const filter = {
      ...(tab ? { status: [...ORDER_TABS[tab]] } : {}),
      ...(eventId ? { event_id: eventId } : {}),
    };
    const query = { [STATUS_PARAM]: tab, [EVENT_PARAM]: eventId };
    const [first, event] = await Promise.all([
      fetchMine<listOrgOrdersResponse>(
        getListOrgOrdersUrl(ctx.orgId, { ...filter, limit: ORG_PAGE_SIZE }),
      ),
      eventId
        ? fetchMine<getEventResponse>(getGetEventUrl(eventId), { missing: [403, 404] })
        : null,
    ]);
    return (
      <main id="main">
        <PanelSayfa genis>
          <PanelBaslik
            sag={
              <Link
                href={deliveryHref(path, 'pending')}
                className={buttonVariants({ variant: 'secondary', size: 'sm' })}
              >
                {t('delivery.pending')}
              </Link>
            }
          >
            {t('title')}
          </PanelBaslik>
          {eventId ? (
            <p className="m-0 flex flex-wrap items-center gap-3">
              <DurumCipi>
                {event ? t('eventFilter', { title: event.title }) : t('eventFilterUnnamed')}
              </DurumCipi>
              <Link
                href={{ pathname: path, query: filterQuery(query, EVENT_PARAM, undefined) }}
                aria-label={t('eventFilterClearLabel')}
                className={buttonVariants({ variant: 'secondary', size: 'sm' })}
              >
                <XIcon aria-hidden="true" />
                {t('eventFilterClear')}
              </Link>
            </p>
          ) : (
            <LinkTabs
              label={t('statusFilter')}
              value={tab ?? ''}
              className="mb-0"
              items={TABS.map((value) => ({
                value: value ?? '',
                label: value ? t(`tabs.${value}`) : t('allStatuses'),
                href: withQuery(path, filterQuery(query, STATUS_PARAM, value)),
              }))}
            />
          )}
          <OrderListView
            key={tab ?? ''}
            orgId={ctx.orgId}
            filter={filter}
            first={first}
            clearHref={path}
          />
        </PanelSayfa>
      </main>
    );
  });
}
