import { ListOrgEntitlementsFeature, ListOrgEntitlementsStatus } from '@/lib/api/generated/model';

/**
 * Hak listelerinin süzgeçleri (WEB-013): Go enum değerleri (kişisel veri değil), Türkçe parametre adları. Bilinmeyen
 * değer `enumParam` ile düşer (API'ye gitmez).
 */
export const FEATURE_PARAM = 'ozellik';

export const ENTITLEMENT_FEATURES = Object.values(ListOrgEntitlementsFeature);
export const ENTITLEMENT_STATUSES = Object.values(ListOrgEntitlementsStatus);
