import { isUuid } from '@/lib/ids';

/**
 * Onaya giden kulübün kimliği (WEB-152): dönüş adresi bütün kulüpler için tektir, hangi kulüp olduğunu Instagram geri
 * getirmez. Yalnız bu sekmenin `sessionStorage`'ında, yalnız kulübün org kimliği; `code`, `state` ve onay adresi hiç
 * yazılmaz. Dönüşte bir kez okunur ve silinir. Depo kapalıysa dönüş sayfası "panelden yeniden başlat" der.
 */
export const PENDING_CLUB_KEY = 'koro.instagram.club';

export function rememberPendingClub(orgId: string): void {
  try {
    window.sessionStorage.setItem(PENDING_CLUB_KEY, orgId);
  } catch {
    // Depo kapalı ya da dolu.
  }
}

export function takePendingClub(): string | undefined {
  try {
    const orgId = window.sessionStorage.getItem(PENDING_CLUB_KEY);
    window.sessionStorage.removeItem(PENDING_CLUB_KEY);
    return orgId && isUuid(orgId) ? orgId : undefined;
  } catch {
    return undefined;
  }
}
