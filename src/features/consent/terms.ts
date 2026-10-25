import { z } from 'zod';

import type { TermsDTO } from '@/lib/api/generated/model';
import { ApiError } from '@/lib/api/http';

/**
 * Kullanım koşulları kabulü (Q-17, BE-118): kayıtta ve koşullar yeni sürüme geçince zorunlu "okudum, kabul ediyorum"
 * kutusu. Kabul edilen sürümün kaydı Go'dadır (`terms_acceptances`); burada yalnız kutunun işaretli olduğu denetlenir.
 * Hangi sürümün güncel olduğuna Go karar verir (`listCurrentNotices` / `getMe.terms`).
 */
export const TERMS_REQUIRED_KEY = 'terms.required';

/** Formdaki kutu: işaretlenmeden gönderim yok (Go da alanı zorunlu tutar). */
export const termsAcceptedField = z.boolean().refine((value) => value, {
  error: () => TERMS_REQUIRED_KEY,
});

/**
 * Go `consent.terms_not_current` (422): gönderilen sürüm artık güncel değil (yeni sürüm yayımlandı ya da emekli
 * oldu). İstemci güncel metni yeniden çekip kutuyu boşaltır; kullanıcı yeni metni görüp yeniden onaylar.
 */
export function isTermsNotCurrent(error: unknown): boolean {
  return error instanceof ApiError && error.code === 'consent.terms_not_current';
}

/** `getMe.terms` → kabul edilecek sürüm: yalnız Go kabul isterse ve güncel sürüm yayımlıysa. */
export function termsToAccept(terms: TermsDTO | undefined): string | null {
  if (!terms?.acceptance_required) return null;
  return terms.current_notice_version_id ?? null;
}
