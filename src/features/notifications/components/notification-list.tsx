import { BellIcon, LockIcon, MessageCircleIcon, ShieldIcon } from 'lucide-react';
import { getFormatter, getTimeZone, getTranslations } from 'next-intl/server';
import type { ReactNode } from 'react';

import { Amblem } from '@/components/koro/kulup-karti';
import { getCurrentUser } from '@/features/auth/server/current-user';
import { readInquiriesOpen } from '@/features/club-inquiries/server/status';
import { loadClub } from '@/features/clubs/data';
import { DurumCipi } from '@/features/me/components/site-page';
import type { NotificationDTO } from '@/lib/api/generated/model';
import { cn } from '@/lib/utils';

import { notificationDays, notificationIcon } from '../day-groups';
import { isSecurityNotification } from '../kind';
import { type ClubSlugLookup, notificationHref, orgKindLookup } from '../link';
import { NotificationRowLink } from './notification-row-link';

/** Eski `/clubs/{id}` bağlantısı için slug: public, önbellekli kulüp okuması (kişisel veri yok). */
const clubSlug: ClubSlugLookup = async (clubId) => (await loadClub(clubId))?.org.slug;

const ICONS = { message: MessageCircleIcon, security: LockIcon, bell: BellIcon } as const;

const rowClassName =
  'group flex min-h-16 items-center gap-3.5 border-b-[1.5px] py-4 text-[15px] leading-[1.4] text-foreground no-underline';

/**
 * Bildirimler (koro-design B19, WEB-111; `listMyNotifications`, en yeni önce): gün başlıklı tek liste ("Bugün",
 * "Dün", "24 Kasım"; Türkiye saatiyle), okunmamış satırda 10 px mor nokta + ekran okuyucuya "Okunmamış:". Satırın
 * tamamı bağlantıdır (`notificationHref`; org bağlantısının paneli okurun üyelik türünden, yönetim bağlantısı yalnız
 * ekranın platform rolü olan okurda; `getMe` istek başına bir kez) ve açılınca okundu sayılır; web karşılığı olmayan
 * yolda satır bağlantısızdır. Metin Go'da tür başına sabittir, kişisel veri taşımaz. Kaynak kuruluşun adı
 * (`source_org.name`, BE-242) başlığın üstünde; zil simgesi yerine kuruluşun amblemi (baş harfler: imzalı `logo_url`
 * okunmaz). Mesaj ve güvenlik bildiriminde türün simgesi kalır. Hesap güvenliği bildiriminde (BE-205,
 * `identity.security_*`) kalkan simgeli "Güvenlik" çipi.
 */
export async function NotificationList({ items }: { items: NotificationDTO[] }) {
  const [t, format, timeZone, me] = await Promise.all([
    getTranslations('notifications'),
    getFormatter(),
    getTimeZone(),
    getCurrentUser(),
  ]);
  const ctx = {
    clubSlug,
    orgKind: orgKindLookup(me.memberships),
    platformRoles: me.platform_roles,
    inquiriesOpen: readInquiriesOpen,
  };
  const hrefs = new Map(
    await Promise.all(
      items.map(
        async (n) =>
          [n.notification_id, await notificationHref(n.link_path, ctx, n.kind, n.data)] as const,
      ),
    ),
  );
  const now = new Date();
  const days = notificationDays(items, now, timeZone);
  const dayTitle = (day: (typeof days)[number]) =>
    day.relative === 0
      ? t('page.today')
      : day.relative === 1
        ? t('page.yesterday')
        : format.dateTime(day.date, { day: 'numeric', month: 'long', timeZone });
  const when = (iso: string, relative: number): ReactNode => {
    const at = new Date(iso);
    if (relative === 0) {
      const minutes = Math.max(0, Math.floor((now.getTime() - at.getTime()) / 60_000));
      if (minutes < 1) return t('page.justNow');
      if (minutes < 60) return t('page.minutesAgo', { count: minutes });
      return t('page.hoursAgo', { count: Math.floor(minutes / 60) });
    }
    if (relative === 1) return format.dateTime(at, { timeStyle: 'short', timeZone });
    return format.dateTime(at, { day: 'numeric', month: 'short', timeZone });
  };
  return (
    <>
      {days.map((day) => (
        <section key={day.key} aria-labelledby={`bildirim-gun-${day.key}`} className="mt-6 mb-0">
          <h2
            id={`bildirim-gun-${day.key}`}
            className="my-0 border-b-[1.5px] pb-2 text-[15px] leading-[22px] font-bold text-muted-foreground"
          >
            {dayTitle(day)}
          </h2>
          <ul className="m-0 list-none p-0">
            {day.items.map((n) => {
              const unread = !n.read_at;
              const icon = notificationIcon(n.kind);
              const Icon = ICONS[icon];
              const source = n.source_org?.name;
              const href = hrefs.get(n.notification_id);
              const body = (
                <>
                  <span
                    aria-hidden="true"
                    className={cn('size-2.5 shrink-0 rounded-full', unread && 'bg-koro-mor')}
                  />
                  {source && icon === 'bell' ? (
                    <Amblem
                      name={source}
                      seed={n.source_org?.org_id}
                      size="sm"
                      className="size-9"
                    />
                  ) : (
                    <span
                      aria-hidden="true"
                      className="inline-flex size-9 shrink-0 items-center justify-center rounded-full bg-secondary text-foreground [&_svg]:size-5"
                    >
                      <Icon />
                    </span>
                  )}
                  <span className="flex min-w-0 flex-1 flex-col gap-1">
                    {source ? (
                      <span className="max-w-full self-start rounded-lg bg-secondary px-2 py-0.5 text-xs font-semibold break-words text-secondary-foreground">
                        {source}
                      </span>
                    ) : null}
                    <span className={cn('break-words', unread && 'font-semibold')}>
                      {unread ? <span className="sr-only">{t('page.unreadPrefix')}</span> : null}
                      {n.title}
                    </span>
                    {n.body ? (
                      <span className="text-sm break-words text-muted-foreground">{n.body}</span>
                    ) : null}
                    {isSecurityNotification(n.kind) ? (
                      <DurumCipi>
                        <ShieldIcon aria-hidden="true" />
                        {t('security')}
                      </DurumCipi>
                    ) : null}
                    <time className="text-[13px] text-muted-foreground" dateTime={n.created_at}>
                      {when(n.created_at, day.relative)}
                    </time>
                  </span>
                </>
              );
              return (
                <li key={n.notification_id}>
                  {href ? (
                    <NotificationRowLink
                      href={href}
                      notificationId={n.notification_id}
                      unread={unread}
                      className={cn(
                        rowClassName,
                        'hover:bg-secondary focus-visible:rounded-xl focus-visible:outline-3 focus-visible:outline-ring',
                      )}
                    >
                      {body}
                    </NotificationRowLink>
                  ) : (
                    <div className={rowClassName}>{body}</div>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </>
  );
}
