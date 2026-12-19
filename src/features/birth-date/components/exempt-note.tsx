'use client';

import { useTranslations } from 'next-intl';

import { Notice } from '@/components/ui/notice';
import { Link } from '@/i18n/navigation';
import { DASHBOARD_PATH } from '@/lib/routes';

/** İstemden muaf ekranın başındaki not (`birthDate.exempt`, `signupDetails.exempt`): bekleyen iş + isteme bağlantı. */
export function ExemptNote({
  namespace,
}: {
  namespace: 'birthDate.exempt' | 'signupDetails.exempt';
}) {
  const t = useTranslations(namespace);
  // Not `main`'in dışında: içerik landmark'ta kalsın diye adlı `aside` (axe `region`).
  return (
    <aside aria-label={t('label')} className="mb-4">
      <Notice role="note">
        {t('notice')} <Link href={DASHBOARD_PATH}>{t('link')}</Link>
      </Notice>
    </aside>
  );
}
