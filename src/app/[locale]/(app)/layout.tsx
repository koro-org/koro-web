import type { Metadata } from 'next';
import type { ReactNode } from 'react';

import { StepUpProvider } from '@/components/forms/step-up';
import { SessionBar } from '@/features/auth/components/session-bar';
import { TermsGate } from '@/features/consent/terms-gate';
import { AppNav } from '@/features/me/components/app-nav';
import { initLocale, type LocaleParams } from '@/i18n/server';

/**
 * Giriş yapmış kullanıcı alanı. Kişisel veri: her zaman noindex (teknik rapor §4.3). Oturum yoksa proxy.ts iyimser
 * olarak /giris'e yönlendirir; gerçek kontrol Go'da (`getMe` 401 → giriş). Üst şerit yalnız gösterimdir.
 * `StepUpProvider`: Go `authz.mfa_required` dediğinde oturumu doğrulatıp isteği bir kez yineleyen panel (WEB-004).
 * `TermsGate`: Go `getMe.terms.acceptance_required` derse içerik yerine kullanım koşullarının yeniden kabul ekranı
 * (BE-118, WEB-007).
 */
export const metadata: Metadata = { robots: { index: false, follow: false } };

export default async function Layout({ children, params }: LocaleParams & { children: ReactNode }) {
  await initLocale(params);
  return (
    <>
      <SessionBar />
      <AppNav />
      <StepUpProvider>
        <TermsGate>{children}</TermsGate>
      </StepUpProvider>
    </>
  );
}
