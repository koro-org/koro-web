import type { ReactNode } from 'react';

import { getCurrentUser } from '@/features/auth/server/current-user';
import type { TermsDTO } from '@/lib/api/generated/model';

import { TermsAcceptance } from './terms-acceptance';

/**
 * Yeniden kabul kapısı (BE-118): Go `getMe.terms.acceptance_required` derse (yeni koşul sürümü yayımlandı ya da hesap
 * defterden önce açıldı) oturumlu alanın içeriği yerine engelleyici kabul ekranı çizilir; kabulden sonra sayfa
 * yenilenir ve içerik görünür. Kural Go'dadır; burada yalnız Go'nun cevabı okunur. Bu bir arayüz kapısıdır: uçların
 * sunucu tarafı zorlaması Go'nun işi (BE-118 yeni ticket önerisi).
 */
export function termsToAccept(terms: TermsDTO | undefined): string | null {
  if (!terms?.acceptance_required) return null;
  return terms.current_notice_version_id ?? null;
}

export async function TermsGate({ children }: { children: ReactNode }) {
  const me = await getCurrentUser();
  const noticeVersionId = termsToAccept(me.terms);
  if (!noticeVersionId) return children;
  return <TermsAcceptance noticeVersionId={noticeVersionId} />;
}
