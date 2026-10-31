import { getTranslations } from 'next-intl/server';

import { actionBarClassName } from '@/components/ui/action-bar';
import { Badge, statusBadgeVariant } from '@/components/ui/badge';
import { buttonVariants } from '@/components/ui/button';
import { CardList, CardListItem } from '@/components/ui/card-list';
import { EventTime } from '@/features/events/components/event-time';
import { eventPath } from '@/features/public/paths';
import { Link } from '@/i18n/navigation';
import type { RegistrationSelfDTO } from '@/lib/api/generated/model';
import { myRegistrationPath, myTicketPath } from '@/lib/routes';

/**
 * Kayıtlarım listesi (stilsiz semantik HTML; veri oturumlu ve önbelleksiz). Etkinlik sayfasına kanonik adresle
 * (`/etkinlikler/<id>-<slug>`, BE-126 `RegistrationEventDTO.slug`) bağlanır.
 */
export async function RegistrationList({ items }: { items: RegistrationSelfDTO[] }) {
  const t = await getTranslations('myEvents');
  return (
    <CardList>
      {items.map((r) => (
        <CardListItem key={r.registration_id}>
          <article>
            <h2>
              <Link href={myRegistrationPath(r.registration_id)}>{r.event.title}</Link>
            </h2>
            <p className="text-sm text-muted-foreground">
              <EventTime value={r.event.starts_at} timeZone={r.event.display_timezone} />
              {r.event.location_name ? ` · ${r.event.location_name}` : null}
            </p>
            <p className="flex flex-wrap items-center gap-2 text-sm">
              {t('statusLabel')}:{' '}
              <Badge variant={statusBadgeVariant(r.status)}>{t(`statuses.${r.status}`)}</Badge>
              {r.status === 'waitlisted' && r.waitlist_position !== null
                ? t('waitlistPosition', { position: r.waitlist_position })
                : null}
            </p>
            {r.event.status === 'cancelled' ? (
              <Badge variant="destructive">{t('eventCancelled')}</Badge>
            ) : null}
            <p className={actionBarClassName}>
              <Link
                href={eventPath(r.event.event_id, r.event.slug)}
                className={buttonVariants({ variant: 'outline', size: 'sm' })}
              >
                {t('eventLink')}
              </Link>
              {r.ticket_available ? (
                <Link
                  href={myTicketPath(r.registration_id)}
                  className={buttonVariants({ size: 'sm' })}
                >
                  {t('ticketLink')}
                </Link>
              ) : null}
            </p>
          </article>
        </CardListItem>
      ))}
    </CardList>
  );
}
