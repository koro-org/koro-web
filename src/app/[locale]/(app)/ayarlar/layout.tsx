import { getTranslations } from 'next-intl/server';
import type { ReactNode } from 'react';

import { PathNav } from '@/components/path-nav';
import { SETTINGS_SECTIONS } from '@/features/settings/sections';
import { initLocale, type LocaleParams } from '@/i18n/server';

/** Ayarlar alt sayfalarının ortak gezinmesi (sekmeler; geçerli bölüm `aria-current`). */
export default async function Layout({ children, params }: LocaleParams & { children: ReactNode }) {
  await initLocale(params);
  const t = await getTranslations('settings');
  return (
    <>
      <PathNav
        label={t('navLabel')}
        items={SETTINGS_SECTIONS.map(({ key, href }) => ({
          href,
          label: t(`sections.${key}.title`),
        }))}
      />
      {children}
    </>
  );
}
