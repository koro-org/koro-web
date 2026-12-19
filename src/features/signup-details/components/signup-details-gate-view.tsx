'use client';

import type { ReactNode } from 'react';

import { isBirthDateExemptPath } from '@/features/birth-date/birth-date';
import { ExemptNote } from '@/features/birth-date/components/exempt-note';
import { usePathname } from '@/i18n/navigation';

import type { SignupDetails } from '../signup-details';
import { SignupDetailsPrompt } from './signup-details-prompt';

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
