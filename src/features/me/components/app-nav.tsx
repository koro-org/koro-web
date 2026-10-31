import { getTranslations } from 'next-intl/server';

import { PathNav } from '@/components/path-nav';
import {
  DASHBOARD_PATH,
  FEED_PATH,
  FOLLOWS_PATH,
  MEMBERSHIPS_PATH,
  MESSAGES_PATH,
  MY_EVENTS_PATH,
  NOTIFICATIONS_PATH,
  PROFILE_PATH,
  SETTINGS_PATH,
} from '@/lib/routes';

const ITEMS = [
  { href: DASHBOARD_PATH, key: 'dashboard' },
  { href: PROFILE_PATH, key: 'profile' },
  { href: MY_EVENTS_PATH, key: 'myEvents' },
  { href: NOTIFICATIONS_PATH, key: 'notifications' },
  { href: FEED_PATH, key: 'feed' },
  { href: FOLLOWS_PATH, key: 'follows' },
  { href: MEMBERSHIPS_PATH, key: 'memberships' },
  { href: MESSAGES_PATH, key: 'messages' },
  { href: SETTINGS_PATH, key: 'settings' },
] as const;

/**
 * Öğrenci alanının ana gezinmesi (üst çubukta; yalnız bağlantılar, görünürlük kararı yok, Go her sayfada yetkiyi
 * denetler). Geçerli bölüm `aria-current` ile işaretli (`PathNav`).
 */
export async function AppNav() {
  const t = await getTranslations('appShell.nav');
  return (
    <PathNav
      label={t('label')}
      items={ITEMS.map((item) => ({ href: item.href, label: t(item.key) }))}
      variant="header"
    />
  );
}
