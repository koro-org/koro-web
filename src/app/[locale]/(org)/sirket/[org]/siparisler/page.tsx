import { XIcon } from 'lucide-react';
import { getTranslations } from 'next-intl/server';

import { DurumCipi, PanelBaslik, PanelSayfa } from '@/components/koro/panel/panel-p2';
import { YoneticiyeAcik } from '@/components/koro/panel/sayfa';
import { buttonVariants } from '@/components/ui/button';
import { LinkTabs } from '@/components/ui/link-tabs';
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
import { OrderListView } from '@/features/purchases/components/order-list';
import { ORDER_STATUSES } from '@/features/purchases/params';
import { Link } from '@/i18n/navigation';
import { getGetEventUrl, type getEventResponse } from '@/lib/api/generated/endpoints/events/events';
import {
  getListOrgOrdersUrl,
  type listOrgOrdersResponse,
} from '@/lib/api/generated/endpoints/orders/orders';

export const generateMetadata = companyTitle('orders');

/** Durum sekmeleri (koro-design `siparisler.html`): Tümü · Ödeme bekliyor · Teslim sürüyor · Tamamlandı · İade ve itiraz. */
const TABS = [undefined, 'awaiting_payment', 'in_fulfilment', 'completed', 'disputed'] as const;

const withQuery = (path: string, query: Record<string, string>) => {
  const search = new URLSearchParams(query).toString();
  return search ? `${path}?${search}` : path;
};

/**
 * Şirketin siparişleri (WEB-013 `listOrgOrders` → WEB-114 koro-design `siparisler.html`): durum sekmeleri ve tablo.
 * Etkinlik süzgeci (BE-199, WEB-086) sponsorluk sonuçlarındaki etkinlik satırından gelir (`?etkinlik=<id>`, sekmesi
 * yok): "Etkinlik: <ad>" çipi + "Filtreyi kaldır"; sekmeler onu korur. İmleç adreste değil. Recruiter'a "yalnız
 * yöneticilere açık" ekranı (satın alma ekranları; Go zaten 403 döner).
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
    const status = enumParam(search, STATUS_PARAM, ORDER_STATUSES);
    const eventId = idParam(search, EVENT_PARAM);
    const filter = { ...(status ? { status } : {}), ...(eventId ? { event_id: eventId } : {}) };
    const query = { [STATUS_PARAM]: status, [EVENT_PARAM]: eventId };
    const path = ctx.paths.company.orders;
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
          <PanelBaslik>{t('title')}</PanelBaslik>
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
              value={status ?? ''}
              className="mb-0"
              items={TABS.map((value) => ({
                value: value ?? '',
                label: value ? t(`tabs.${value}`) : t('allStatuses'),
                href: withQuery(path, filterQuery(query, STATUS_PARAM, value)),
              }))}
            />
          )}
          <OrderListView orgId={ctx.orgId} filter={filter} first={first} clearHref={path} />
        </PanelSayfa>
      </main>
    );
  });
}
