import { useTranslations } from 'next-intl';

/**
 * Sözleşmede düz `string` olan durum alanlarının etiketi (`SellerLineDTO.order_status`, `fulfillment_status`,
 * `LineStateDTO` …; WEB-012). Bilinen değer `sales.<grup>.<değer>` çevirisiyle, bilinmeyen (Go yeni durum ekledi)
 * olduğu gibi gösterilir; sayfa kırılmaz. Şirket paneli (WEB-013) sipariş durumları için de kullanır.
 */
export type StatusGroup = 'orderStatuses' | 'fulfillmentStatuses' | 'fulfilledVia';

export function useStatusLabel() {
  const t = useTranslations('sales');
  return (group: StatusGroup, value: string) => {
    const key = `${group}.${value}` as never;
    return t.has(key) ? t(key) : value;
  };
}
