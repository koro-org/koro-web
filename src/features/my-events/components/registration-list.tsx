import { getTranslations } from 'next-intl/server';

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
    <ul>
      {items.map((r) => (
        <li key={r.registration_id}>
          <article>
            <h2>
              <Link href={myRegistrationPath(r.registration_id)}>{r.event.title}</Link>
            </h2>
            <p>
              <EventTime value={r.event.starts_at} timeZone={r.event.display_timezone} />
              {r.event.location_name ? ` · ${r.event.location_name}` : null}
            </p>
            <p>
              {t('statusLabel')}: {t(`statuses.${r.status}`)}
              {r.status === 'waitlisted' && r.waitlist_position !== null
                ? ` · ${t('waitlistPosition', { position: r.waitlist_position })}`
                : null}
            </p>
            <p>
              <Link href={eventPath(r.event.event_id, r.event.slug)}>{t('eventLink')}</Link>
            </p>
            {r.event.status === 'cancelled' ? <p>{t('eventCancelled')}</p> : null}
            {r.ticket_available ? (
              <p>
                <Link href={myTicketPath(r.registration_id)}>{t('ticketLink')}</Link>
              </p>
            ) : null}
          </article>
        </li>
      ))}
    </ul>
  );
}
