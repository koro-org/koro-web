'use client';

import { LoadMore } from '@/components/load-more';
import { CardList, CardListItem } from '@/components/ui/card-list';
import {
  adminListRefundRequests,
  listOrgRefundRequests,
  listOrgSalesRefundRequests,
} from '@/lib/api/generated/endpoints/payments/payments';
import type {
  AdminListRefundRequestsParams,
  ListOrgRefundRequestsParams,
  ListOrgSalesRefundRequestsParams,
  RefundRequestDTO,
} from '@/lib/api/generated/model';
import { type CursorPage, useCursorPages } from '@/lib/api/cursor-pages';
import { mappedPage } from '@/lib/api/pages';
import { ADMIN_FINANCE_PATHS, orgPanelPaths, type PanelKind } from '@/lib/routes';

import { type RefundRequestRow, toRefundRequestRow } from '../model';
import { RefundRequestRowView } from './refund-request-summary';

/**
 * İade talebi listeleri (WEB-024): alıcı şirketin talepleri (`listOrgRefundRequests`, en yeni önce), satıcı org'un
 * satılan kalemlerine açılanlar (`listOrgSalesRefundRequests`) ve finansın kuyruğu (`adminListRefundRequests`, en eski
 * önce). İlk sayfa sunucuda satır görünümüne çevrilmiş gelir; devamı tarayıcıdan ham istekle ve yine eşlenerek
 * (`mappedPage`; imleç URL'de değil, sorgu önbelleği yok). Süzgeçler yalnız Go enum'u ve sipariş kimliği.
 */
export type RefundRequestSource =
  | { kind: 'buyer'; orgId: string; params: ListOrgRefundRequestsParams }
  | { kind: 'seller'; orgId: string; panel: PanelKind; params: ListOrgSalesRefundRequestsParams }
  | { kind: 'staff'; params: AdminListRefundRequestsParams };

function nextPage(source: RefundRequestSource, pageSize: number, cursor: string) {
  const page = { limit: pageSize, cursor };
  switch (source.kind) {
    case 'buyer':
      return listOrgRefundRequests(source.orgId, { ...source.params, ...page });
    case 'seller':
      return listOrgSalesRefundRequests(source.orgId, { ...source.params, ...page });
    case 'staff':
      return adminListRefundRequests({ ...source.params, ...page });
  }
}

function refundRequestHref(source: RefundRequestSource, refundRequestId: string): string {
  switch (source.kind) {
    case 'buyer':
      return orgPanelPaths('company', source.orgId).company.refundRequest(refundRequestId);
    case 'seller':
      return orgPanelPaths(source.panel, source.orgId).salesRefundRequest(refundRequestId);
    case 'staff':
      return ADMIN_FINANCE_PATHS.refundRequest(refundRequestId);
  }
}

export function RefundRequestPages({
  source,
  first,
  pageSize,
  empty,
}: {
  source: RefundRequestSource;
  first: CursorPage<RefundRequestRow>;
  pageSize: number;
  empty: string;
}) {
  const pages = useCursorPages<RefundRequestRow>(first, (cursor) =>
    mappedPage<RefundRequestDTO, RefundRequestRow>(
      nextPage(source, pageSize, cursor),
      toRefundRequestRow,
    ),
  );
  if (pages.items.length === 0) return <p>{empty}</p>;
  return (
    <>
      <CardList>
        {pages.items.map((row) => (
          <CardListItem key={row.refund_request_id}>
            <RefundRequestRowView
              row={row}
              href={refundRequestHref(source, row.refund_request_id)}
              viewer={source.kind}
            />
          </CardListItem>
        ))}
      </CardList>
      <LoadMore pages={pages} />
    </>
  );
}
