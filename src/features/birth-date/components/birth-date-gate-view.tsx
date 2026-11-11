'use client';

import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';

import { Notice } from '@/components/ui/notice';
import { Link, usePathname } from '@/i18n/navigation';
import { DASHBOARD_PATH } from '@/lib/routes';

import { isBirthDateExemptPath } from '../birth-date';
import { BirthDatePrompt } from './birth-date-prompt';

/**
 * Doğum tarihi isteyen hesabın ekranı (`BirthDateGate`'in istemci yarısı): yol muafsa (kişisel veri başvuruları,
 * rızalar) içerik bir notla görünür, değilse içerik yerine istem. Karar yol değiştikçe yeniden verilir (düzen
 * gezinmede yeniden çizilmez; `usePathname` istemcide güncel). İstemin kapatma düğmesi yoktur.
 */
export function BirthDateGateView({ children }: { children: ReactNode }) {
  const t = useTranslations('birthDate.exempt');
  const pathname = usePathname();
  if (!isBirthDateExemptPath(pathname)) return <BirthDatePrompt />;
  return (
    <>
      {/* Not `main`'in dışında: içerik landmark'ta kalsın diye adlı `aside` (axe `region`). */}
      <aside aria-label={t('label')} className="mb-4">
        <Notice role="note">
          {t('notice')} <Link href={DASHBOARD_PATH}>{t('link')}</Link>
        </Notice>
      </aside>
      {children}
    </>
  );
}
