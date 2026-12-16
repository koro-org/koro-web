'use client';

import { useTranslations } from 'next-intl';

import { tabListClassName, tabTriggerClassName } from '@/components/ui/tab-styles';
import { Link, usePathname } from '@/i18n/navigation';
import { CLUB_CLAIMS_PATH, FOLLOWS_PATH, MEMBERSHIPS_PATH, MUTES_PATH } from '@/lib/routes';
import { cn } from '@/lib/utils';

/** Sekme sırası prototipten (koro-design B22 `adim`): Takip · Üyelik · Sessize alınan · Sahiplenme. */
const TABS = [
  { key: 'follows', href: FOLLOWS_PATH },
  { key: 'memberships', href: MEMBERSHIPS_PATH },
  { key: 'mutes', href: MUTES_PATH },
  { key: 'clubClaims', href: CLUB_CLAIMS_PATH },
] as const;

/**
 * Kulüplerim bölümleri (WEB-111): her sekme kendi adresi (`/kuluplerim`, `/uyelik`, `/sessize-alinan`,
 * `/sahiplenme`); geçerli olan `aria-current="page"`, görünüm sekme şeridi (seçilide limon nokta). Düzende durduğu
 * için yol tarayıcıda okunur.
 */
export function KuluplerimSekmeleri() {
  const t = useTranslations('follows.nav');
  const pathname = usePathname();
  return (
    <nav aria-label={t('label')} className="mb-0 border-t">
      <ul className={cn(tabListClassName, 'm-0 list-none p-0 pt-2')}>
        {TABS.map(({ key, href }) => (
          <li key={key} className="shrink-0">
            <Link
              href={href}
              aria-current={pathname === href ? 'page' : undefined}
              className={cn(tabTriggerClassName, 'text-base no-underline')}
            >
              {t(key)}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
