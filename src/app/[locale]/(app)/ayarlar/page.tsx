import { getTranslations } from 'next-intl/server';

import { SETTINGS_SECTIONS } from '@/features/settings/sections';
import { Link } from '@/i18n/navigation';
import { titleMetadata } from '@/i18n/metadata';
import { initLocale, type LocaleParams } from '@/i18n/server';

export const generateMetadata = titleMetadata('settings.title');

export default async function Page({ params }: LocaleParams) {
  await initLocale(params);
  const t = await getTranslations('settings');
  return (
    <main id="main">
      <h1>{t('title')}</h1>
      <ul>
        {SETTINGS_SECTIONS.map(({ key, href }) => (
          <li key={key}>
            <Link href={href}>{t(`sections.${key}.title`)}</Link>
            <p>{t(`sections.${key}.description`)}</p>
          </li>
        ))}
      </ul>
    </main>
  );
}
