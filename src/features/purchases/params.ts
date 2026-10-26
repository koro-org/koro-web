import {
  BrowseOfferingsServiceCategory,
  BrowseOfferingsSort,
  ListOrgOrdersStatus,
} from '@/lib/api/generated/model';

/**
 * Katalog ve sipariş listesinin süzgeçleri (WEB-013; fatura süzgeçleri `features/invoices/model.ts`): Go enum değerleri ve teklif başlığı araması (kişisel veri değil;
 * katalog herkese açık teklifleri listeler). Parametre adları Türkçe; bilinmeyen değer `enumParam` ile düşer.
 */
export const SEARCH_PARAM = 'ara';
export const CATEGORY_PARAM = 'kategori';
export const SORT_PARAM = 'sirala';

export const SERVICE_CATEGORIES = Object.values(BrowseOfferingsServiceCategory);
export const OFFERING_SORTS = Object.values(BrowseOfferingsSort);
export const ORDER_STATUSES = Object.values(ListOrgOrdersStatus);

/** Sorgu metni parametresi: tek değer, kırpılmış, sözleşme sınırında (`q` ≤ 100); boşsa yok. */
export function textParam(
  search: Record<string, string | string[] | undefined>,
  name: string,
  max: number,
): string | undefined {
  const raw = search[name];
  const value = (Array.isArray(raw) ? raw[0] : raw)?.trim();
  return value ? value.slice(0, max) : undefined;
}
