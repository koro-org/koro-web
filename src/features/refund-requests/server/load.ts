import 'server-only';

import { notFound } from 'next/navigation';
import { cache } from 'react';

import { fetchMine } from '@/features/me/server/fetch';
import {
  getGetRefundRequestUrl,
  type getRefundRequestResponse,
} from '@/lib/api/generated/endpoints/payments/payments';

import { toBuyerRefundRequestView, toSellerRefundRequestView } from '../model';

/**
 * Org panelinde tek iade talebi (`getRefundRequest`; WEB-024), oturumla ve önbelleksiz, istek başına bir kez. Go talebi
 * alıcı şirketin üyelerine, satıcının personeline (satıcı görünümü: IBAN ve alıcı kullanıcısı yok) ve personele
 * gösterir, başkasına 404. Panel yalnız **yoldaki org'un tarafını** çizer: şirket panelinde başka şirketin talebi, kulüp
 * panelinde başka satıcının talebi 404 (yetki değil, panel tutarlılığı; yetki Go'da). Sayfaya yalnız görünüm modeli
 * gider (`model.ts`).
 */
const loadRefundRequest = cache((refundRequestId: string) =>
  fetchMine<getRefundRequestResponse>(getGetRefundRequestUrl(refundRequestId)),
);

export async function loadBuyerRefundRequest(orgId: string, refundRequestId: string) {
  const dto = await loadRefundRequest(refundRequestId);
  if (dto.org_id !== orgId) notFound();
  return toBuyerRefundRequestView(dto);
}

export async function loadSellerRefundRequest(orgId: string, refundRequestId: string) {
  const dto = await loadRefundRequest(refundRequestId);
  if (dto.seller_org_id !== orgId) notFound();
  return toSellerRefundRequestView(dto);
}
