import { rangeSearch } from '@/features/stats/filters';
import type { ListOrgPurchaseLinesParams, RangeDTO } from '@/lib/api/generated/model';

export const DELIVERY_PARAM = 'teslim';
export type DeliveryFilter = Pick<ListOrgPurchaseLinesParams, 'fulfillment_status' | 'from' | 'to'>;
export const DELIVERY_STATUSES = [
  'pending',
  'marked',
] as const satisfies readonly DeliveryFilter['fulfillment_status'][];

/** Yapılacaklar tüm açık işleri, teslim kartı ise gösterdiği dönemin kalemlerini açar. */
export function deliveryHref(
  orders: string,
  status: DeliveryFilter['fulfillment_status'],
  range?: RangeDTO,
) {
  const search = new URLSearchParams({ [DELIVERY_PARAM]: status, ...rangeSearch(range ?? {}) });
  return `${orders}?${search}`;
}
