'use client';

import { useTranslations } from 'next-intl';
import dynamic from 'next/dynamic';
import type { ReactNode } from 'react';

import { lazyGateRetry } from '@/components/forms/lazy-gate';
import { Notice } from '@/components/ui/notice';
import { Link, usePathname } from '@/i18n/navigation';
import { TERMS_PATH } from '@/lib/routes';

import {
  isTermsExemptPath,
  termsExemptHref,
  type TermsExemptSection,
  termsExemptSection,
} from './terms-exempt';

/** Kapı oturumlu her sayfanın kabuğunda, ekranı nadiren çizilir: formu çizilince iner (WEB-214). */
const TermsAcceptance = dynamic(() =>
  import('./terms-acceptance')
    .then((module) => module.TermsAcceptance)
    .catch(
      lazyGateRetry('terms-acceptance', () =>
        import('./terms-acceptance').then((module) => module.TermsAcceptance),
      ),
    ),
);

/**
 * Kabul bekleyen kullanıcının ekranı (`TermsGate`'in istemci yarısı): yol muafsa (konuşmalar; T-404, BE-162b) içerik
 * bir notla görünür, değilse içerik yerine kabul ekranı. Karar yol değiştikçe yeniden verilir (düzen gezinmede yeniden
 * çizilmez; `usePathname` istemcide güncel). Muaf ekranda kapıdaki eylemler (gönder, şikâyet) Go'nun 403'üyle ortak
 * kabul diyaloğunu açar. Kapıdan muaf bölümü olan ekranda (güvenlik ayarlarının telefon/SMS bölümü; WEB-067) kabul
 * ekranının altında yalnız o bölüm (`exemptSections`, sunucuda `TermsGate` kurar) görünür.
 */
export function TermsGateView({
  noticeVersionId,
  exemptSections,
  children,
}: {
  noticeVersionId: string;
  exemptSections?: Partial<Record<TermsExemptSection, ReactNode>>;
  children: ReactNode;
}) {
  const t = useTranslations('terms.gate');
  const pathname = usePathname();
  if (!isTermsExemptPath(pathname)) {
    const section = termsExemptSection(pathname);
    return (
      <TermsAcceptance
        noticeVersionId={noticeVersionId}
        exemptHref={termsExemptHref(pathname)}
        exemptSection={section ? exemptSections?.[section] : undefined}
      />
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
