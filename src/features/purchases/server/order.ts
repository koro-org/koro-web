import 'server-only';

import { notFound } from 'next/navigation';
import { cache } from 'react';

import { fetchMine } from '@/features/me/server/fetch';
import { type getOrderResponse, getGetOrderUrl } from '@/lib/api/generated/endpoints/orders/orders';

/**
 * Şirket panelinde sipariş (`getOrder`; WEB-013), oturumla ve önbelleksiz, istek başına bir kez. Go siparişi alıcı
 * şirketin üyelerine ve satıcıya gösterir; panel yalnız **bu şirketin alıcı görünümünü** çizer: başka şirketin
 * siparişi ya da satıcı görünümü bu panelde 404 (yetki değil, panel tutarlılığı; yetki Go'da).
 */
export const loadBuyerOrder = cache(async (orgId: string, orderId: string) => {
  const order = await fetchMine<getOrderResponse>(getGetOrderUrl(orderId));
  if (order.view !== 'buyer' || order.org_id !== orgId) notFound();
  return order;
});
