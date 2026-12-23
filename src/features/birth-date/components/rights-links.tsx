'use client';

import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';

import { Link } from '@/i18n/navigation';
import { CONSENTS_PATH, DATA_REQUESTS_PATH } from '@/lib/routes';

/** Panelin küçük yazısında alt alta iki bağlantı da en az 24 px yüksek kalsın (WCAG 2.5.8). */
const LINK_CLASS = 'inline-flex min-h-6 items-center';

/**
 * Kapatılamayan istemlerin (doğum tarihi, kayıt bilgileri) altındaki bağlantılar: istemle örtülmeyen kişisel veri
 * başvuruları ve izinler (`isBirthDateExemptPath`; KVKK md. 11).
 */
export function RightsLinks({ intro }: { intro: ReactNode }) {
  const t = useTranslations('birthDate.prompt');
  return (
    <>
      <p className="mt-8 text-muted-foreground">{intro}</p>
      <ul>
        <li>
          <Link href={DATA_REQUESTS_PATH} className={LINK_CLASS}>
            {t('dataRequestsLink')}
          </Link>
        </li>
        <li>
          <Link href={CONSENTS_PATH} className={LINK_CLASS}>
            {t('consentsLink')}
          </Link>
        </li>
      </ul>
    </>
  );
}
