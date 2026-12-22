import { getTranslations } from 'next-intl/server';

import { wholePage } from '@/components/shell/whole-page';
import { AyarKarti, AyarMetni } from '@/features/me/components/site-page';
import { SettingsPage } from '@/features/settings/components/settings-page';

import { getCurrentUser } from '@/features/auth/server/current-user';
import { fetchMine } from '@/features/me/server/fetch';
import { NotificationPreferencesForm } from '@/features/settings/components/notification-preferences-form';
import { WebPushSettings } from '@/features/web-push/components/web-push-settings';
import { titleMetadata } from '@/i18n/metadata';
import { initLocale, type LocaleParams } from '@/i18n/server';
import {
  type getMyNotificationPreferencesResponse,
  type getMyWebPushConfigResponse,
  getGetMyNotificationPreferencesUrl,
  getGetMyWebPushConfigUrl,
} from '@/lib/api/generated/endpoints/notify/notify';
import { serverEnv } from '@/lib/env';

export const generateMetadata = titleMetadata('settings.sections.notifications.title');

/**
 * Bildirim tercihleri + tarayıcı bildirimleri (WEB-058): Go web push'u kapattıysa (`enabled=false`, anahtar yok) bölüm
 * çizilmez; tercih tablosunun `web_push` kanalı yine Go'nun listesinden gelir.
 */
async function Page({ params }: LocaleParams) {
  await initLocale(params);
  const [t, preferences, webPush, me] = await Promise.all([
    getTranslations('settings'),
    fetchMine<getMyNotificationPreferencesResponse>(getGetMyNotificationPreferencesUrl()),
    fetchMine<getMyWebPushConfigResponse>(getGetMyWebPushConfigUrl()),
    getCurrentUser(),
  ]);
  return (
    <SettingsPage title={t('sections.notifications.title')}>
      <NotificationPreferencesForm items={preferences.items} />
      {webPush.enabled && webPush.vapid_public_key ? (
        <WebPushSettings
          config={webPush}
          userId={me.user_id}
          serviceWorker={serverEnv().KORO_SERVICE_WORKER}
        />
      ) : null}
      <AyarKarti id="eposta-listeleri" title={t('notifications.listsTitle')}>
        <AyarMetni>{t('notifications.listsBody')}</AyarMetni>
      </AyarKarti>
    </SettingsPage>
  );
}

export default wholePage(Page);
