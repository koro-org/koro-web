import type { ReactNode } from 'react';

import { StepUpProvider } from '@/components/forms/step-up';
import { TermsGate } from '@/features/consent/terms-gate';

import { SessionBar } from './session-bar';

/**
 * Oturumlu alanların ortak çerçevesi (`(app)`, `(org)` layout'ları): üst şerit, alan gezinmesi, `StepUpProvider`
 * (Go `authz.mfa_required` → oturumu doğrulat, isteği bir kez yinele; WEB-004) ve `TermsGate` (Go
 * `getMe.terms.acceptance_required` → içerik yerine kabul ekranı; BE-118, WEB-007). Yetki kararı yok.
 */
export function SignedInShell({ nav, children }: { nav?: ReactNode; children: ReactNode }) {
  return (
    <>
      <SessionBar />
      {nav}
      <StepUpProvider>
        <TermsGate>{children}</TermsGate>
      </StepUpProvider>
    </>
  );
}
