'use client';

import { useTranslations } from 'next-intl';

import { Link, usePathname } from '@/i18n/navigation';
import { FEED_PATH, HIDDEN_POSTS_PATH, SAVED_POSTS_PATH } from '@/lib/routes';
import { cn } from '@/lib/utils';

const SECTIONS = [
  { key: 'feed', href: FEED_PATH },
  { key: 'saved', href: SAVED_POSTS_PATH },
  { key: 'hidden', href: HIDDEN_POSTS_PATH },
] as const;

/**
 * Duyuru bölümleri (koro-design B10 `koro-ayar-menu--yatay`, WEB-111): Akış · Kaydedilenler · Gizlenenler, her biri
 * ayrı sayfa; geçerli olan `aria-current="page"` (ton zemin + limon nokta). Düzende durduğu için yol tarayıcıda.
 */
export function FeedNav() {
  const t = useTranslations('feed.nav');
  const pathname = usePathname();
  return (
    <nav aria-label={t('label')} className="mb-6">
      <ul className="m-0 flex list-none gap-1 overflow-x-auto p-0">
        {SECTIONS.map(({ key, href }) => {
          const current = pathname === href;
          return (
            <li key={key} className="shrink-0">
              <Link
                href={href}
                aria-current={current ? 'page' : undefined}
                className={cn(
                  'flex min-h-11 items-center gap-2 rounded-full px-4 py-2 font-bold whitespace-nowrap text-foreground no-underline hover:bg-secondary',
                  current &&
                    'bg-secondary text-primary after:size-1.5 after:rounded-full after:bg-koro-limon',
                )}
              >
                {t(key)}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
