'use client';

import dynamic from 'next/dynamic';
import type { ReactNode } from 'react';

import { lazyGateRetry } from '@/components/forms/lazy-gate';
import { isBirthDateExemptPath } from '@/features/birth-date/birth-date-exempt';
import { ExemptNote } from '@/features/birth-date/components/exempt-note';
import { usePathname } from '@/i18n/navigation';

import type { SignupDetails } from '../signup-details';

/** Kapı oturumlu her sayfanın kabuğunda, ekranı nadiren çizilir: formu çizilince iner (WEB-214). */
const SignupDetailsPrompt = dynamic(() =>
  import('./signup-details-prompt')
    .then((module) => module.SignupDetailsPrompt)
    .catch(
      lazyGateRetry('signup-details-prompt', () =>
        import('./signup-details-prompt').then((module) => module.SignupDetailsPrompt),
      ),
    ),
);

/**
 * `SignupDetailsGate`'in istemci yarısı: doğum tarihi istemiyle aynı muaf yollarda (kişisel veri başvuruları, izinler)
 * içerik bir notla görünür, başka her yerde içerik yerine istem (kapatma düğmesi yok).
 */
export function SignupDetailsGateView({
  details,
  children,
}: {
  details: SignupDetails;
  children: ReactNode;
}) {
  const pathname = usePathname();
  if (!isBirthDateExemptPath(pathname)) return <SignupDetailsPrompt details={details} />;
  return (
    <>
      <ExemptNote namespace="signupDetails.exempt" />
      {children}
    </>
  );
}
