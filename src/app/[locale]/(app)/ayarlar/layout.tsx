import { getTranslations } from 'next-intl/server';
import type { ReactNode } from 'react';

import { SETTINGS_SECTIONS } from '@/features/settings/sections';
import { Link } from '@/i18n/navigation';
import { initLocale, type LocaleParams } from '@/i18n/server';

/** Ayarlar alt sayfalarının ortak gezinmesi (stilsiz). */
export default async function Layout({ children, params }: LocaleParams & { children: ReactNode }) {
  await initLocale(params);
  const t = await getTranslations('settings');
  return (
    <>
      <nav aria-label={t('navLabel')}>
        <ul>
          {SETTINGS_SECTIONS.map(({ key, href }) => (
            <li key={key}>
              <Link href={href}>{t(`sections.${key}.title`)}</Link>
            </li>
          ))}
        </ul>
      </nav>
      {children}
    </>
  );
}
