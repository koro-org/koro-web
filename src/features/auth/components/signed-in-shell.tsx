import type { ReactNode } from 'react';

import { StepUpProvider } from '@/components/forms/step-up';
import { PageContainer, PanelFrame } from '@/components/shell/page-container';
import { SiteHeader } from '@/components/shell/site-header';
import { getCurrentUser } from '@/features/auth/server/current-user';
import { BirthDateGate } from '@/features/birth-date/components/birth-date-gate';
import { TermsGate } from '@/features/consent/terms-gate';
import { SignupDetailsGate } from '@/features/signup-details/components/signup-details-gate';

import { SessionBar } from './session-bar';

/**
 * Oturumlu alanların ortak çerçevesi (`(app)`, `(org)` layout'ları; yönetim WEB-095'ten beri `PanelShell`): üst çubuk (`SiteHeader`: alan
 * gezinmesi `nav` + `SessionBar`; dar ekranda "Menü" arkasında), isteğe bağlı yan menü (`aside`: yönetim paneli),
 * `StepUpProvider` (Go `authz.mfa_required` → oturumu doğrulat, isteği bir kez yinele; WEB-004) ve `TermsGate` (Go
 * `getMe.terms.acceptance_required` → içerik yerine kabul ekranı; BE-118, WEB-007), onun içinde `BirthDateGate` (Go
 * `getMe.birth_date_required` → içerik yerine kapatılamayan doğum tarihi istemi; BE-202, WEB-088). Gezinme ve çıkış
 * kapıların dışındadır (kabul ekranında ve istemde de görünür). Yetki kararı yok.
 */
export function SignedInShell({
  nav,
  aside,
  children,
}: {
  nav?: ReactNode;
  aside?: ReactNode;
  children: ReactNode;
}) {
  const content = <SignedInGates>{children}</SignedInGates>;
  return (
    <>
      <SiteHeader nav={nav} end={<SessionBar />} />
      <PageContainer>
        {aside ? <PanelFrame aside={aside}>{content}</PanelFrame> : content}
      </PageContainer>
    </>
  );
}

/**
 * Oturumlu içeriğin kapıları (`SignedInShell` ve panel kabuğu `PanelShell`, WEB-095): `StepUpProvider` → `TermsGate`
 * → `SignupDetailsGate` (Go `getMe.signup_details_unconfirmed`; BE-269, WEB-150) → `BirthDateGate`. Gezinme kapıların
 * dışında kalır.
 */
export async function SignedInGates({ children }: { children: ReactNode }) {
  const me = await getCurrentUser();
  return (
    <StepUpProvider mfaEnabled={me.mfa_enabled}>
      <TermsGate>
        <SignupDetailsGate>
          <BirthDateGate>{children}</BirthDateGate>
        </SignupDetailsGate>
      </TermsGate>
    </StepUpProvider>
  );
}
