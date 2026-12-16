import 'server-only';

import { notFound } from 'next/navigation';
import { cache } from 'react';

import { fetchMine } from '@/features/me/server/fetch';
import { type getOrderResponse, getGetOrderUrl } from '@/lib/api/generated/endpoints/orders/orders';

/**
 * Şirket panelinde sipariş (`getOrder`; WEB-013), oturumla ve önbelleksiz, istek başına bir kez. Go siparişi alıcı
 * şirketin üyelerine ve satıcıya gösterir; panel yalnız **bu şirketin alıcı görünümünü** çizer: başka şirketin
 * siparişi ya da satıcı görünümü bu panelde bulunamaz (yetki değil, panel tutarlılığı; yetki Go'da). `findBuyerOrder`
 * bulunamayanı `null` döndürür (sayfa kendi "bulunamadı" hâlini çizer, WEB-113); `loadBuyerOrder` 404 verir.
 */
export const findBuyerOrder = cache(async (orgId: string, orderId: string) => {
  const order = await fetchMine<getOrderResponse>(getGetOrderUrl(orderId), { missing: [404] });
  if (!order || order.view !== 'buyer' || order.org_id !== orgId) return null;
  return order;
});

export const loadBuyerOrder = cache(async (orgId: string, orderId: string) => {
  const order = await findBuyerOrder(orgId, orderId);
  if (!order) notFound();
  return order;
});
