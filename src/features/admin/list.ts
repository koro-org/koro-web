import { AdminListUniversitiesState } from '@/lib/api/generated/model/adminListUniversitiesState';

/**
 * Yönetim listelerinin ortak değerleri (WEB-015). Süzgeç parametreleri Türkçe ve yalnız Go'nun enum değerlerini ya
 * da kişisel olmayan metni (org/üniversite/beceri adı) taşır; kişi arama ölçütleri ve imleç URL'ye girmez (devamı
 * `useCursorPages`). Org paneliyle ortak süzgeç yardımcıları `features/org/list.ts`'tedir (`enumParam`, `FilterNav`).
 */
export const ADMIN_PAGE_SIZE = 25;

export const KIND_PARAM = 'tur';
export const QUERY_PARAM = 'ara';
export const REASON_PARAM = 'neden';
export const TARGET_PARAM = 'hedef';
export const SORT_PARAM = 'sira';
export const CATEGORY_PARAM = 'kategori';
export const SCOPE_PARAM = 'kapsam';
/** Geçmiş kayıtlar da (değer `1`). */
export const HISTORY_PARAM = 'gecmis';

/** Tek değerli serbest metin süzgeci (kişisel olmayan; ör. org adı): kırpılır, `max` ile sınırlanır, boşsa yok. */
export function textParam(
  search: Record<string, string | string[] | undefined>,
  name: string,
  max: number,
): string | undefined {
  const raw = search[name];
  const value = (Array.isArray(raw) ? raw[0] : raw)?.trim();
  return value ? value.slice(0, max) : undefined;
}

export function flagParam(search: Record<string, string | string[] | undefined>, name: string) {
  const raw = search[name];
  return (Array.isArray(raw) ? raw[0] : raw) === '1';
}

/**
 * Etkinlik süzgeci (`adminListUniversities`/`adminListSkills` `state`, BE-128): Go'nun varsayılanı `all` (süzgeçsiz);
 * adreste yalnız `active`/`inactive` (`STATUS_PARAM`). Çeviri `admin.states.<değer>`.
 * Değerler Orval'ın modelinden: bu dosya genel bakışın istemci betiğindedir, zod dosyası içe aktarılmaz (WEB-218).
 */
export const ACTIVE_STATES = Object.values(AdminListUniversitiesState).filter((s) => s !== 'all');
