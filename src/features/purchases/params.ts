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
/** Paket kataloğu (WEB-114): üniversite kimliği ve kullanıcının yazdığı TL üst sınırı (kuruşa sunucuda çevrilir). */
export const UNIVERSITY_PARAM = 'universite';
export const PRICE_PARAM = 'fiyat';

export const SERVICE_CATEGORIES = Object.values(BrowseOfferingsServiceCategory);
/** Katalogdaki kategori çipleri (koro-design `paketler.html`: "Diğer" çipi yok; adresteki `other` yine geçerli). */
export const CATALOG_CATEGORIES = SERVICE_CATEGORIES.filter((c) => c !== 'other');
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
