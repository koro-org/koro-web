import { useFormatter } from 'next-intl';
import { getTranslations } from 'next-intl/server';

import { EtkinlikListesi } from '@/components/koro/etkinlik-satiri';
import { TakvimYapragi } from '@/components/koro/takvim-yapragi';
import { eventPath } from '@/features/public/paths';
import { Link } from '@/i18n/navigation';
import type { RegistrationSelfDTO, StaffEventDTO } from '@/lib/api/generated/model';
import { orgPanelPaths, ticketPath } from '@/lib/routes';

import { ticketState } from '../ticket-state';
import { TicketChip, type TicketChipTone } from './ticket-chip';

/** Tarih ve saat yan yana kalır. Salon ve düzenleyen kendi satırlarında sarılır. */
function TicketRow({
  event,
  href,
  tone,
  label,
}: {
  event: RegistrationSelfDTO['event'] | StaffEventDTO;
  href: string;
  tone: TicketChipTone;
  label: string;
}) {
  const format = useFormatter();
  const start = new Date(event.starts_at);
  const timeZone = event.display_timezone;
  return (
    <li className="relative grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-4 gap-y-3 border-t-[1.5px] py-4 wrap-anywhere has-[[data-card-link]:focus-visible]:outline-3 has-[[data-card-link]:focus-visible]:outline-offset-2 has-[[data-card-link]:focus-visible]:outline-ring md:grid-cols-[auto_1fr_1.5fr_auto]">
      <TakvimYapragi date={start} timeZone={timeZone} size="sm" />
      <div>
        <time
          dateTime={event.starts_at}
          className="text-xl font-bold whitespace-nowrap tabular-nums"
        >
          {format.dateTime(start, { hour: '2-digit', minute: '2-digit', timeZone })}
        </time>
        {event.location_name ? (
          <p className="m-0 text-sm text-muted-foreground">{event.location_name}</p>
        ) : null}
      </div>
      <div className="max-md:col-span-full">
        <h2 className="my-0 text-lg leading-6 font-bold">
          <Link
            href={href}
            data-card-link=""
            className="text-foreground no-underline after:absolute after:inset-0 after:content-[''] hover:underline focus-visible:outline-none"
          >
            {event.title}
          </Link>
        </h2>
        {event.org?.name ? (
          <p className="m-0 text-sm text-muted-foreground">{event.org.name}</p>
        ) : null}
      </div>
      <TicketChip tone={tone} className="justify-self-start whitespace-normal max-md:col-span-full">
        {label}
      </TicketChip>
    </li>
  );
}

/** Görevli satırı kapı ekranına (kulüpte check-in açıksa), yoksa etkinlik sayfasına gider. */
export async function RegistrationList({
  items,
  staff = [],
}: {
  items: readonly RegistrationSelfDTO[];
  staff?: readonly StaffEventDTO[];
}) {
  const t = await getTranslations('tickets.status');
  const statuses = await getTranslations('myEvents.statuses');
  const chip = (r: RegistrationSelfDTO): { tone: TicketChipTone; label: string } => {
    switch (ticketState(r)) {
      case 'ticket':
      case 'confirmed':
        return { tone: 'kayitli', label: t('confirmed') };
      case 'attended':
        return { tone: 'kayitli', label: t('attended') };
      case 'pending':
        return { tone: 'bekleme', label: t('pending') };
      case 'waitlisted':
        return {
          tone: 'bekleme',
          label:
            r.waitlist_position !== null
              ? t('waitlistedAt', { position: r.waitlist_position })
              : t('waitlisted'),
        };
      case 'eventCancelled':
        return { tone: 'iptal', label: t('eventCancelled') };
      case 'closed':
        return { tone: 'bekleme', label: statuses(r.status) };
    }
  };
  return (
    <EtkinlikListesi>
      {staff.map((e) => (
        <TicketRow
          key={`staff-${e.event_id}`}
          event={e}
          href={
            e.org.kind === 'club' && e.checkin_enabled
              ? orgPanelPaths('club', e.org.org_id).event(e.event_id).door
              : eventPath(e.event_id, e.slug)
          }
          tone="bekleme"
          label={t('staff')}
        />
      ))}
      {items.map((r) => (
        <TicketRow
          key={r.registration_id}
          event={r.event}
          href={ticketPath(r.registration_id)}
          {...chip(r)}
        />
      ))}
    </EtkinlikListesi>
  );
}
