import { getTranslations } from 'next-intl/server';

import { PathNav } from '@/components/path-nav';
import { CONVERSATIONS_PATH, MESSAGES_PATH } from '@/lib/routes';

import { ME_SURFACE } from '../api';
import { openUnreadTotal } from '../server/read';

/**
 * Öğrencinin "Mesajlar" sekmeleri (WEB-047): iletişim talepleri (mevcut sayfa, WEB-005) ve kabulden doğan konuşmalar.
 * Konuşmalar sekmesi açık konuşmalardaki okunmamış mesaj sayısını taşır (Go `unread_count` toplamı).
 */
export async function MessagesTabs() {
  const [t, unread] = await Promise.all([
    getTranslations('conversations.tabs'),
    openUnreadTotal(ME_SURFACE),
  ]);
  return (
    <PathNav
      label={t('label')}
      items={[
        { href: MESSAGES_PATH, label: t('requests') },
        {
          href: CONVERSATIONS_PATH,
          label: unread > 0 ? t('conversationsUnread', { count: unread }) : t('conversations'),
        },
      ]}
    />
  );
}
