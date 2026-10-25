import type { ReactNode } from 'react';

import { getCurrentUser } from '@/features/auth/server/current-user';

import { termsToAccept } from './terms';
import { TermsAcceptance } from './terms-acceptance';

/**
 * Yeniden kabul kapısı (BE-118): Go `getMe.terms.acceptance_required` derse (yeni koşul sürümü yayımlandı ya da hesap
 * defterden önce açıldı) oturumlu alanın içeriği yerine engelleyici kabul ekranı çizilir; kabulden sonra sayfa
 * yenilenir ve içerik görünür. Kural Go'dadır; burada yalnız Go'nun cevabı okunur. Uçların sunucu tarafı zorlaması
 * Go'da (BE-124: 403 `consent.terms_acceptance_required`); oturumlu alan dışındaki yazma eylemleri o hatayı
 * `TermsPromptProvider` ile karşılar (WEB-009).
 */
export async function TermsGate({ children }: { children: ReactNode }) {
  const me = await getCurrentUser();
  const noticeVersionId = termsToAccept(me.terms);
  if (!noticeVersionId) return children;
  return <TermsAcceptance noticeVersionId={noticeVersionId} />;
}
