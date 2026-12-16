'use client';

import { useTranslations } from 'next-intl';

import { Link, usePathname } from '@/i18n/navigation';
import { cn } from '@/lib/utils';

import { SETTINGS_SECTIONS } from '../sections';

/**
 * Ayarlar alt menüsü (koro-design `koro-ayar-menu`, WEB-111): gerçek bağlantılar, geçerli bölüm `aria-current="page"`
 * (alt sayfasında `true`), seçili satır ton zeminli + limon nokta. 1024 px altında üstte yatay kayan şerit.
 */
export function SettingsMenu() {
  const t = useTranslations('settings');
  const pathname = usePathname();
  return (
    <nav aria-label={t('navLabel')} className="mb-6 min-w-0 lg:mb-0">
      <ul className="m-0 flex list-none gap-1 overflow-x-auto p-0 lg:flex-col lg:overflow-visible">
        {SETTINGS_SECTIONS.map(({ key, href }) => {
          const current =
            pathname === href ? 'page' : pathname.startsWith(`${href}/`) ? 'true' : undefined;
          return (
            <li key={key} className="shrink-0">
              <Link
                href={href}
                aria-current={current}
                className={cn(
                  'flex min-h-11 items-center gap-2 rounded-full px-4 py-2 font-bold whitespace-nowrap text-foreground no-underline hover:bg-secondary',
                  current &&
                    'bg-secondary text-primary after:size-1.5 after:rounded-full after:bg-koro-limon',
                )}
              >
                {t(`sections.${key}.title`)}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
