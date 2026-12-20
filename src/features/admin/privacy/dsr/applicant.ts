import type { SearchRow } from '@/components/item-search';
import type { AdminUserSummaryDTO } from '@/lib/api/generated/model';

/**
 * Başvuranın hesabını kayıt formunda seçme (WEB-180, UX `kvkk-kullanici-sec`; saf, birim testli). Arama ucu
 * `adminQueryUsers` (03 §5.1 `identity.user.search`: destek, DPO, platform yöneticisi) hesap özetinin alanlarını
 * döndürür. Eşleşmeyi doğrulamak için gereken en az bilgi gösterilir: ad soyad ve e-postanın maskeli hâli (yerel kısmın
 * ilk harfi + alan adı). Yanıt bu satıra indirgenir. Durum, kayıt türü, MFA, tarihler ve tam e-posta bileşen
 * durumuna girmez. Personel kendi başvurusunu kaydedemez (Go 403 `kvkk.own_request`). Bu yüzden kendi hesabı görünür ama
 * seçilemez. Bu yalnız ipucudur, karar Go'dadır.
 */
export type ApplicantRow = SearchRow & { name?: string; email?: string };

/** Bir aramada gösterilen hesap sayısı (devamı "daha fazla" ile). Go her aramayı bulunanlarla denetime yazar. */
export const APPLICANT_PAGE_SIZE = 10;

const MASK = '•••';

/** `ada.yilmaz@example.com` → `a•••@example.com`. Biçimsiz değerde yalnız maske. */
export function maskEmail(email: string): string {
  const value = email.trim();
  const at = value.lastIndexOf('@');
  if (at <= 0 || at === value.length - 1) return MASK;
  const [first] = Array.from(value.slice(0, at));
  return `${first}${MASK}@${value.slice(at + 1)}`;
}

export function toApplicantRow(
  user: Pick<AdminUserSummaryDTO, 'user_id' | 'first_name' | 'last_name' | 'email'>,
  selfId: string,
): ApplicantRow {
  const name = [user.first_name, user.last_name]
    .map((part) => part?.trim())
    .filter(Boolean)
    .join(' ');
  return {
    value: user.user_id,
    pickable: user.user_id !== selfId,
    ...(name ? { name } : {}),
    ...(user.email ? { email: maskEmail(user.email) } : {}),
  };
}
