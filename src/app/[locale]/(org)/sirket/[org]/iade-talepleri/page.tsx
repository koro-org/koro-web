import { getTranslations } from 'next-intl/server';

import { PanelBant, PanelBaslik, PanelSayfa } from '@/components/koro/panel/panel-p2';
import { LinkTabs } from '@/components/ui/link-tabs';
import { companyTitle } from '@/features/company/metadata';
import { companyAdminHint } from '@/features/company/roles';
import { fetchMine } from '@/features/me/server/fetch';
import {
  enumParam,
  idParam,
  ORG_PAGE_SIZE,
  type SearchParams,
  STATUS_PARAM,
} from '@/features/org/list';
import { openOrgPage, type OrgRouteParams } from '@/features/org/server/context';
import { guardOrgPage } from '@/features/org/server/guard';
import { BuyerRefundTable } from '@/features/refund-requests/components/buyer-refund-table';
import { RefundCreatePanel } from '@/features/refund-requests/components/refund-options';
import {
  LINE_PARAM,
  ORDER_PARAM,
  REFUND_REQUEST_STATUSES,
  SENT_PARAM,
  toRefundOptionView,
  toRefundRequestRow,
} from '@/features/refund-requests/model';
import {
  getListOrgOrdersUrl,
  type listOrgOrdersResponse,
} from '@/lib/api/generated/endpoints/orders/orders';
import {
  getListOrderRefundRequestsUrl,
  getListOrgRefundRequestsUrl,
  type listOrderRefundRequestsResponse,
  type listOrgRefundRequestsResponse,
} from '@/lib/api/generated/endpoints/payments/payments';
import { mapPage } from '@/lib/api/pages';

export const generateMetadata = companyTitle('refundRequests');

/**
 * Şirketin iade talepleri (WEB-024 `listOrgRefundRequests` → WEB-114 koro-design `iadeler.html`): "İade talebi
 * oluştur" yan paneli (ayrı form rotası yok; sipariş ayrıntısındaki bağlantı `?siparis=<id>&kalem=<id>` ile paneli
 * ön seçimle açar; sipariş seçimi de adrese yazılır, kalem seçenekleri `listOrderRefundRequests` ile sunucuda), durum
 * sekmeleri ve tablo. Şirketin bütün üyeleri görür (Q-29); talebi yönetici açar ve geri çeker. Gönderimden sonra
 * `?gonderildi=1` → "talebin gönderildi" bandı.
 */
export default async function Page({
  params,
  searchParams,
}: OrgRouteParams & { searchParams: Promise<SearchParams> }) {
  const ctx = await openOrgPage(params, 'company');
  return guardOrgPage(async () => {
    const search = await searchParams;
    const status = enumParam(search, STATUS_PARAM, REFUND_REQUEST_STATUSES);
    const orderId = idParam(search, ORDER_PARAM);
    const lineId = idParam(search, LINE_PARAM);
    const sent = search[SENT_PARAM] === '1';
    const admin = companyAdminHint(ctx.role);
    const filter = status ? { status } : {};
    const path = ctx.paths.company.refundRequests;
    const [t, tList, first, orders, options] = await Promise.all([
      getTranslations('refundRequests.buyer'),
      getTranslations('refundRequests'),
      fetchMine<listOrgRefundRequestsResponse>(
        getListOrgRefundRequestsUrl(ctx.orgId, { ...filter, limit: ORG_PAGE_SIZE }),
      ),
      admin
        ? fetchMine<listOrgOrdersResponse>(
            getListOrgOrdersUrl(ctx.orgId, { limit: ORG_PAGE_SIZE }),
            {
              missing: [403],
            },
          )
        : null,
      admin && orderId
        ? fetchMine<listOrderRefundRequestsResponse>(
            getListOrderRefundRequestsUrl(ctx.orgId, orderId),
            { missing: [403, 404] },
          )
        : null,
    ]);
    return (
      <main id="main">
        <PanelSayfa genis>
          <PanelBaslik
            sag={
              <>
                {admin ? (
                  <RefundCreatePanel
                    orgId={ctx.orgId}
                    admin={admin}
                    orders={(orders?.items ?? []).map((o) => ({
                      orderId: o.order_id,
                      orderNo: o.order_no,
                    }))}
                    {...(options
                      ? {
                          selection: {
                            orderId: options.order_id,
                            orderNo: options.order_no,
                            currency: options.currency,
                            lines: options.lines.map(toRefundOptionView),
                            ...(lineId ? { lineId } : {}),
                          },
                        }
                      : {})}
                  />
                ) : null}
              </>
            }
          >
            {t('listTitle')}
          </PanelBaslik>
          {sent ? (
            <div role="status">
              <PanelBant>{t('sentNote')}</PanelBant>
            </div>
          ) : null}
          <LinkTabs
            label={tList('list.statusFilter')}
            value={status ?? ''}
            className="mb-0"
            items={[
              { value: '', href: path, label: tList('list.allStatuses') },
              ...REFUND_REQUEST_STATUSES.map((value) => ({
                value,
                href: `${path}?${STATUS_PARAM}=${value}`,
                label: tList(`statuses.${value}`),
              })),
            ]}
          />
          <BuyerRefundTable
            key={status ?? ''}
            orgId={ctx.orgId}
            params={filter}
            first={mapPage(first, toRefundRequestRow)}
            pageSize={ORG_PAGE_SIZE}
            admin={admin}
            clearHref={path}
          />
        </PanelSayfa>
      </main>
    );
  });
}
