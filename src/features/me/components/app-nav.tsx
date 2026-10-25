import { getTranslations } from 'next-intl/server';

import { Link } from '@/i18n/navigation';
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

/** Öğrenci alanının ana gezinmesi (yalnız bağlantılar; görünürlük kararı yok, Go her sayfada yetkiyi denetler). */
export async function AppNav() {
  const t = await getTranslations('appShell.nav');
  return (
    <nav aria-label={t('label')}>
      <ul>
        {ITEMS.map((item) => (
          <li key={item.href}>
            <Link href={item.href}>{t(item.key)}</Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
