import { getTranslations } from 'next-intl/server';

import { EmailChangeConfirm } from '@/features/settings/components/email-change-confirm';
import { titleMetadata } from '@/i18n/metadata';
import { initLocale, type LocaleParams } from '@/i18n/server';

export const generateMetadata = titleMetadata('settings.emailConfirm.title');

export default async function Page({ params }: LocaleParams) {
  await initLocale(params);
  const t = await getTranslations('settings.emailConfirm');
  return (
    <main id="main">
      <h1>{t('title')}</h1>
      <EmailChangeConfirm />
    </main>
  );
}
