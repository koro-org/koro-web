import { getTranslations } from 'next-intl/server';

import { Badge } from '@/components/ui/badge';
import { CardList, CardListItem } from '@/components/ui/card-list';
import { getCurrentUser } from '@/features/auth/server/current-user';
import { loadClub } from '@/features/clubs/data';
import { EventTime } from '@/features/events/components/event-time';
import { MeActionButton } from '@/features/me/components/me-action-button';
import { Link } from '@/i18n/navigation';
import type { NotificationDTO } from '@/lib/api/generated/model';

import { isSecurityNotification } from '../kind';
import { type ClubSlugLookup, notificationHref, orgKindLookup } from '../link';

/** Eski `/clubs/{id}` bağlantısı için slug: public, önbellekli kulüp okuması (kişisel veri yok). */
const clubSlug: ClubSlugLookup = async (clubId) => (await loadClub(clubId))?.org.slug;

/**
 * Bildirimler (`listMyNotifications`, en yeni önce). Metinler Go'da tür başına sabittir ve kişisel veri taşımaz.
 * Okunmamış bildirimde "Okundu işaretle"; bağlantı yalnız web karşılığı bilinen yollarda (`notificationHref`; org
 * bağlantısının paneli okurun üyelik türünden, yönetim bağlantısı yalnız ekranın platform rolü olan okurda; `getMe`
 * istek başına bir kez). Hesap güvenliği bildiriminde (BE-205, `identity.security_*`) kalkan simgeli "Güvenlik" rozeti.
 */
export async function NotificationList({ items }: { items: NotificationDTO[] }) {
  const [t, me] = await Promise.all([getTranslations('notifications'), getCurrentUser()]);
  const ctx = {
    clubSlug,
    orgKind: orgKindLookup(me.memberships),
    platformRoles: me.platform_roles,
  };
  const hrefs = await Promise.all(items.map((n) => notificationHref(n.link_path, ctx, n.kind)));
  return (
    <CardList>
      {items.map((n, i) => {
        const href = hrefs[i];
        return (
          <CardListItem key={n.notification_id}>
            <article aria-labelledby={`notification-${n.notification_id}`}>
              <h2 id={`notification-${n.notification_id}`}>
                {href ? <Link href={href}>{n.title}</Link> : n.title}
              </h2>
              <p className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
                <EventTime value={n.created_at} />
                <Badge variant={n.read_at ? 'outline' : 'default'}>
                  {n.read_at ? t('read') : t('unread')}
                </Badge>
                {isSecurityNotification(n.kind) ? (
                  <Badge variant="outline">
                    <ShieldIcon />
                    {t('security')}
                  </Badge>
                ) : null}
              </p>
              {n.body ? <p className="text-sm">{n.body}</p> : null}
              {n.read_at ? null : (
                <MeActionButton
                  action={{ kind: 'markNotificationRead', notificationId: n.notification_id }}
                  label={t('markRead')}
                />
              )}
            </article>
          </CardListItem>
        );
      })}
    </CardList>
  );
}

/** Kalkan simgesi (süs; anlamı yanındaki metindedir). */
function ShieldIcon() {
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      viewBox="0 0 24 24"
      className="size-3.5"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M12 3l7 3v5c0 4.5-3 8.5-7 10-4-1.5-7-5.5-7-10V6l7-3z" />
    </svg>
  );
}
