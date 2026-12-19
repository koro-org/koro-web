'use client';

import type { ReactNode } from 'react';

import { usePathname } from '@/i18n/navigation';

import { isBirthDateExemptPath } from '../birth-date';
import { BirthDatePrompt } from './birth-date-prompt';
import { ExemptNote } from './exempt-note';

/**
 * Doğum tarihi isteyen hesabın ekranı (`BirthDateGate`'in istemci yarısı): yol muafsa (kişisel veri başvuruları,
 * rızalar) içerik bir notla görünür, değilse içerik yerine istem. Karar yol değiştikçe yeniden verilir (düzen
 * gezinmede yeniden çizilmez; `usePathname` istemcide güncel). İstemin kapatma düğmesi yoktur.
 */
export function BirthDateGateView({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  if (!isBirthDateExemptPath(pathname)) return <BirthDatePrompt />;
  return (
    <>
      <ExemptNote namespace="birthDate.exempt" />
      {children}
    </>
  );
}
