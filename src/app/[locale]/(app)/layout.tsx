import type { Metadata } from 'next';
import type { ReactNode } from 'react';

import { StepUpProvider } from '@/components/forms/step-up';
import { PageContainer } from '@/components/shell/page-container';
import { SiteFooter } from '@/components/shell/site-footer';
import { SignedInSiteHeader, SiteBottomBarFor } from '@/features/auth/components/site-chrome';
import { BirthDateGate } from '@/features/birth-date/components/birth-date-gate';
import { TermsGate } from '@/features/consent/terms-gate';
import { initLocale, type LocaleParams } from '@/i18n/server';

/**
 * Giriş yapmış kullanıcı alanı. Kişisel veri: her zaman noindex (teknik rapor §4.3). Oturum yoksa proxy.ts iyimser
 * olarak /giris'e yönlendirir; gerçek kontrol Go'da (`getMe` 401 → giriş). Kabuk ana siteninkidir (07 §3.1, WEB-094):
 * oturumlu üst çubuk, altbilgi, mobil alt çubuk. İçerik `SignedInShell`'deki kapılarla aynı sırada: `StepUpProvider`
 * (WEB-004), `TermsGate` (BE-118, WEB-007), onun içinde `BirthDateGate` (BE-202, WEB-088); gezinme ve çıkış
 * kapıların dışında (kabul ekranında ve istemde de görünür).
 */
export const metadata: Metadata = { robots: { index: false, follow: false } };

export default async function Layout({ children, params }: LocaleParams & { children: ReactNode }) {
  await initLocale(params);
  return (
    <>
      <SignedInSiteHeader />
      <PageContainer footer className="flex-1">
        <StepUpProvider>
          <TermsGate>
            <BirthDateGate>{children}</BirthDateGate>
          </TermsGate>
        </StepUpProvider>
      </PageContainer>
      <SiteFooter />
      <SiteBottomBarFor />
    </>
  );
}
