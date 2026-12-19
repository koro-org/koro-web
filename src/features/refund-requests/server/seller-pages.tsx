import 'server-only';

import { getTranslations } from 'next-intl/server';
import { notFound } from 'next/navigation';
import type { ReactNode } from 'react';

import {
  Ikincil,
  PanelBant,
  PanelBaslik,
  PanelSayfa,
  YalinKart,
} from '@/components/koro/panel/panel-p2';
import { buttonVariants } from '@/components/ui/button';
import { fetchMine } from '@/features/me/server/fetch';
import { EvidenceFile } from '@/features/files/components/evidence-file';
import { FilterNav } from '@/features/org/components/filter-nav';
import { KurumListeSayfasi } from '@/features/org/components/kurum-listesi';
import { enumParam, ORG_PAGE_SIZE, type SearchParams, STATUS_PARAM } from '@/features/org/list';
import { sellerManagerHint } from '@/features/org/roles';
import type { OrgContext } from '@/features/org/server/context';
import { Link } from '@/i18n/navigation';
import {
  getListOrgSalesRefundRequestsUrl,
  type listOrgSalesRefundRequestsResponse,
} from '@/lib/api/generated/endpoints/payments/payments';
import { mapPage } from '@/lib/api/pages';
import { isUuid } from '@/lib/ids';

import { RefundEvidenceDownload } from '../components/refund-request-actions';
import { RefundRequestPages } from '../components/refund-request-pages';
import { RefundRequestSummary } from '../components/refund-request-summary';
import { REFUND_REQUEST_STATUSES, toRefundRequestRow } from '../model';
import { loadSellerRefundRequest } from './load';

/**
 * Satılan kalemlerin iade talepleri, satıcı görünümü (WEB-024; kulüp ve üniversite panelleri ortak, WEB-031). Bileşen
 * değil işlevdir: okumalar sayfanın `guardOrgPage`'i içinde beklenir. Satıcıya alıcının IBAN'ı ve talebi açan
 * kullanıcısı gösterilmez (Go göndermez, görünüm modeli de taşımaz); kararı Koro finans verir. Kanıt dosyası satıcıya
 * açıktır (Q-29), yalnız tıklanınca ve yalnız `sellerManagerHint`'te (kariyer merkezi talebi görür, kanıtı indiremez;
 * 03 §5.16 `read_evidence` k-cs).
 */

/** Talepler (`listOrgSalesRefundRequests`, en yeni önce): durum süzgeci (Go'nun değerleri). */
export async function renderSellerRefundRequests(
  ctx: OrgContext,
  search: SearchParams,
): Promise<ReactNode> {
  const status = enumParam(search, STATUS_PARAM, REFUND_REQUEST_STATUSES);
  const filter = status ? { status: [status] } : {};
  const [t, tList, first] = await Promise.all([
    getTranslations('refundRequests.seller'),
    getTranslations('refundRequests'),
    fetchMine<listOrgSalesRefundRequestsResponse>(
      getListOrgSalesRefundRequestsUrl(ctx.orgId, { ...filter, limit: ORG_PAGE_SIZE }),
    ),
  ]);
  return (
    <KurumListeSayfasi>
      <PanelBaslik
        sag={
          <Link className={buttonVariants({ variant: 'outline' })} href={ctx.paths.sales}>
            {t('salesBack')}
          </Link>
        }
      >
        {t('listTitle')}
      </PanelBaslik>
      <Ikincil>{t('listIntro')}</Ikincil>
      <FilterNav
        label={tList('list.statusFilter')}
        path={ctx.paths.salesRefundRequests}
        name={STATUS_PARAM}
        current={status}
        options={[
          { label: tList('list.allStatuses') },
          ...REFUND_REQUEST_STATUSES.map((value) => ({
            value,
            label: tList(`statuses.${value}`),
          })),
        ]}
      />
      <RefundRequestPages
        key={status ?? ''}
        source={{ kind: 'seller', orgId: ctx.orgId, panel: ctx.kind, params: filter }}
        first={mapPage(first, toRefundRequestRow)}
        pageSize={ORG_PAGE_SIZE}
        empty={tList('list.empty')}
      />
    </KurumListeSayfasi>
  );
}

/**
 * Tek talep (`getRefundRequest`, satıcı görünümü): kalem, tutar, alıcının nedeni ve açıklaması, durum, ret gerekçesi,
 * açılan iadenin durumu.
 */
export async function renderSellerRefundRequest(
  ctx: OrgContext,
  refundRequestId: string,
): Promise<ReactNode> {
  if (!isUuid(refundRequestId)) notFound();
  const [t, r] = await Promise.all([
    getTranslations('refundRequests.seller'),
    loadSellerRefundRequest(ctx.orgId, refundRequestId),
  ]);
  return (
    <main id="main">
      <PanelSayfa>
        <PanelBaslik
          sag={
            <Link
              className={buttonVariants({ variant: 'outline' })}
              href={ctx.paths.salesRefundRequests}
            >
              {t('back')}
            </Link>
          }
        >
          {t('detailTitle', { orderNo: r.order_no })}
        </PanelBaslik>
        <PanelBant>{t('decisionNote')}</PanelBant>
        <YalinKart className="gap-4 *:my-0">
          <RefundRequestSummary
            request={r}
            viewer="seller"
            orderHref={ctx.paths.sale(r.order_id)}
          />
          {r.has_evidence ? (
            <div>
              <EvidenceFile
                purpose="refund_request_evidence"
                state={r.evidence_file_state}
                download={
                  sellerManagerHint(ctx.role) ? (
                    <RefundEvidenceDownload refundRequestId={r.refund_request_id} />
                  ) : null
                }
              />
            </div>
          ) : null}
        </YalinKart>
      </PanelSayfa>
    </main>
  );
}
