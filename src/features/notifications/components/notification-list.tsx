import { getTranslations } from 'next-intl/server';

import { EventTime } from '@/features/events/components/event-time';
import { MeActionButton } from '@/features/me/components/me-action-button';
import { Link } from '@/i18n/navigation';
import type { NotificationDTO } from '@/lib/api/generated/model';

import { notificationHref } from '../link';

/**
 * Bildirimler (`listMyNotifications`, en yeni önce). Metinler Go'da tür başına sabittir ve kişisel veri taşımaz.
 * Okunmamış bildirimde "Okundu işaretle"; bağlantı yalnız web karşılığı bilinen yollarda.
 */
export async function NotificationList({ items }: { items: NotificationDTO[] }) {
  const t = await getTranslations('notifications');
  return (
    <ul>
      {items.map((n) => {
        const href = notificationHref(n.link_path);
        return (
          <li key={n.notification_id}>
            <article aria-labelledby={`notification-${n.notification_id}`}>
              <h2 id={`notification-${n.notification_id}`}>
                {href ? <Link href={href}>{n.title}</Link> : n.title}
              </h2>
              <p>
                <EventTime value={n.created_at} />
                {' · '}
                {n.read_at ? t('read') : t('unread')}
              </p>
              {n.body ? <p>{n.body}</p> : null}
              {n.read_at ? null : (
                <MeActionButton
                  action={{ kind: 'markNotificationRead', notificationId: n.notification_id }}
                  label={t('markRead')}
                />
              )}
            </article>
          </li>
        );
      })}
    </ul>
  );
}
