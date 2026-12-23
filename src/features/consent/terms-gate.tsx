import type { ReactNode } from 'react';

import { getCurrentUser } from '@/features/auth/server/current-user';
import { LazyPhoneSection } from '@/features/security/components/phone-section-lazy';
import { reauthKind } from '@/features/security/reauth-kind';

import { termsToAccept } from './terms-status';
import { TermsGateView } from './terms-gate-view';

/**
 * Yeniden kabul kapısı (BE-118): Go `getMe.terms.acceptance_required` derse (yeni koşul sürümü yayımlandı ya da hesap
 * defterden önce açıldı) oturumlu alanın içeriği yerine engelleyici kabul ekranı çizilir; kabulden sonra sayfa
 * yenilenir ve içerik görünür. Kural Go'dadır; burada yalnız Go'nun cevabı okunur. Uçların sunucu tarafı zorlaması
 * Go'da (BE-124: 403 `consent.terms_acceptance_required`); oturumlu alan dışındaki yazma eylemleri o hatayı
 * `TermsPromptProvider` ile karşılar (WEB-009). Konuşma ekranları muaftır (T-404, BE-162b; `terms-exempt.ts`):
 * kapat / sessize al / aç kabulsüz çalışır, ekran bir notla açılır; karar istemcide yoldan (`TermsGateView`).
 * Güvenlik ayarlarında telefon/SMS bölümü de muaftır (WEB-067, BE-178): kabul ekranının altında yalnız o bölüm
 * çizilir (`termsExemptSection`), öteki güvenlik ayarları kabulü bekler.
 */
export async function TermsGate({ children }: { children: ReactNode }) {
  const me = await getCurrentUser();
  const noticeVersionId = termsToAccept(me.terms);
  if (!noticeVersionId) return children;
  const sections = {
    securityPhone: me.sms_available ? (
      <LazyPhoneSection
        available
        phone={me.phone}
        reauth={reauthKind(me.mfa_enabled)}
        mfaRequiredByRole={me.mfa_required_by_role ?? false}
      />
    ) : undefined,
  };
  return (
    <TermsGateView noticeVersionId={noticeVersionId} exemptSections={sections}>
      {children}
    </TermsGateView>
  );
}
