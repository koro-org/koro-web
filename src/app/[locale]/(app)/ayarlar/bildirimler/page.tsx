import { getTranslations } from 'next-intl/server';

import { fetchMine } from '@/features/me/server/fetch';
import { NotificationPreferencesForm } from '@/features/settings/components/notification-preferences-form';
import { titleMetadata } from '@/i18n/metadata';
import { initLocale, type LocaleParams } from '@/i18n/server';
import {
  type getMyNotificationPreferencesResponse,
  getGetMyNotificationPreferencesUrl,
} from '@/lib/api/generated/endpoints/notify/notify';

export const generateMetadata = titleMetadata('settings.sections.notifications.title');

export default async function Page({ params }: LocaleParams) {
  await initLocale(params);
  const [t, preferences] = await Promise.all([
    getTranslations('settings'),
    fetchMine<getMyNotificationPreferencesResponse>(getGetMyNotificationPreferencesUrl()),
  ]);
  return (
    <main id="main">
      <h1>{t('sections.notifications.title')}</h1>
      <p>{t('notifications.intro')}</p>
      <NotificationPreferencesForm items={preferences.items} />
    </main>
  );
}
