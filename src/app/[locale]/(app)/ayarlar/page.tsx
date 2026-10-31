import { getTranslations } from 'next-intl/server';

import { CardList, CardListItem } from '@/components/ui/card-list';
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
      <CardList>
        {SETTINGS_SECTIONS.map(({ key, href }) => (
          <CardListItem key={key}>
            <Link href={href} className="font-semibold text-primary hover:underline">
              {t(`sections.${key}.title`)}
            </Link>
            <p className="mb-0 text-sm text-muted-foreground">{t(`sections.${key}.description`)}</p>
          </CardListItem>
        ))}
      </CardList>
    </main>
  );
}
