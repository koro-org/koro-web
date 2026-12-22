'use client';

import dynamic from 'next/dynamic';
import type { ReactNode } from 'react';

import { lazyGateRetry } from '@/components/forms/lazy-gate';
import { usePathname } from '@/i18n/navigation';

import { isBirthDateExemptPath } from '../birth-date-exempt';
import { ExemptNote } from './exempt-note';

/** Kapı oturumlu her sayfanın kabuğunda, ekranı nadiren çizilir: formu çizilince iner (WEB-214). */
const BirthDatePrompt = dynamic(() =>
  import('./birth-date-prompt')
    .then((module) => module.BirthDatePrompt)
    .catch(
      lazyGateRetry('birth-date-prompt', () =>
        import('./birth-date-prompt').then((module) => module.BirthDatePrompt),
      ),
    ),
);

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
