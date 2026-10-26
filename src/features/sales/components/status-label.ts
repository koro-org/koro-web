import { useTranslations } from 'next-intl';

import {
  OrderDTOModelCode,
  OrderDTOStatus,
  OrderLineDTOFulfilledVia,
  OrderLineDTOFulfillmentStatus,
} from '@/lib/api/generated/model';

/**
 * Sipariş/kalem durumlarının etiketi (`SellerLineDTO.order_status`, `fulfillment_status`, `LineStateDTO`,
 * `OrderDTO.model_code` …; WEB-012). Değerler sözleşmenin enum'larıdır (BE-127): grup yalnız kendi enum'unu alır
 * (tip denetimi), her değerin `sales.<grup>.<değer>` çevirisi `STATUS_ENUMS` ile testte denetlenir.
 */
export type StatusValues = {
  orderStatuses: OrderDTOStatus;
  fulfillmentStatuses: OrderLineDTOFulfillmentStatus;
  fulfilledVia: OrderLineDTOFulfilledVia;
  modelCodes: OrderDTOModelCode;
};
export type StatusGroup = keyof StatusValues;

/** Grupların sözleşme değerleri (çeviri bütünlüğü testi). */
export const STATUS_ENUMS: { [G in StatusGroup]: readonly StatusValues[G][] } = {
  orderStatuses: Object.values(OrderDTOStatus),
  fulfillmentStatuses: Object.values(OrderLineDTOFulfillmentStatus),
  fulfilledVia: Object.values(OrderLineDTOFulfilledVia),
  modelCodes: Object.values(OrderDTOModelCode),
};

export function useStatusLabel() {
  const t = useTranslations('sales');
  return <G extends StatusGroup>(group: G, value: StatusValues[G]): string =>
    t(`${group}.${value}` as never);
}
