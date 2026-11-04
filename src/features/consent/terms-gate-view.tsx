'use client';

import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';

import { Notice } from '@/components/ui/notice';
import { Link, usePathname } from '@/i18n/navigation';
import { TERMS_PATH } from '@/lib/routes';

import { TermsAcceptance } from './terms-acceptance';
import { isTermsExemptPath, termsExemptHref } from './terms-exempt';

/**
 * Kabul bekleyen kullanıcının ekranı (`TermsGate`'in istemci yarısı): yol muafsa (konuşmalar; T-404, BE-162b) içerik
 * bir notla görünür, değilse içerik yerine kabul ekranı. Karar yol değiştikçe yeniden verilir (düzen gezinmede yeniden
 * çizilmez; `usePathname` istemcide güncel). Muaf ekranda kapıdaki eylemler (gönder, şikâyet) Go'nun 403'üyle ortak
 * kabul diyaloğunu açar.
 */
export function TermsGateView({
  noticeVersionId,
  children,
}: {
  noticeVersionId: string;
  children: ReactNode;
}) {
  const t = useTranslations('terms.gate');
  const pathname = usePathname();
  if (!isTermsExemptPath(pathname)) {
    return (
      <TermsAcceptance noticeVersionId={noticeVersionId} exemptHref={termsExemptHref(pathname)} />
    );
  }
  return (
    <>
      <Notice role="note" className="mb-4">
        {t('exemptNotice')} <Link href={TERMS_PATH}>{t('exemptAccept')}</Link>
      </Notice>
      {children}
    </>
  );
}
