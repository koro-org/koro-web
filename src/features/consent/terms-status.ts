import type { TermsDTO } from '@/lib/api/generated/model';

/** `getMe.terms` → kabul edilecek sürüm: yalnız Go kabul isterse ve güncel sürüm yayımlıysa. Şemasız modül (kök düzende; WEB-211). */
export function termsToAccept(terms: TermsDTO | undefined): string | null {
  if (!terms?.acceptance_required) return null;
  return terms.current_notice_version_id ?? null;
}
