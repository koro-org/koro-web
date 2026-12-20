import { useFormatter } from 'next-intl';
import { getTranslations } from 'next-intl/server';

import { EtkinlikListesi } from '@/components/koro/etkinlik-satiri';
import { TakvimYapragi } from '@/components/koro/takvim-yapragi';
import { eventPath } from '@/features/public/paths';
import { Link } from '@/i18n/navigation';
import type { RegistrationSelfDTO, StaffEventDTO } from '@/lib/api/generated/model';
import { MY_STAFF_EVENTS_PATH, orgPanelPaths, ticketPath } from '@/lib/routes';

import { ticketState } from '../ticket-state';
import { TicketChip, type TicketChipTone } from './ticket-chip';

/** Tarih ve saat yan yana kalır. Salon ve düzenleyen kendi satırlarında sarılır. */
function TicketRow({
  event,
  href,
  tone,
  label,
  action,
  heading: Heading = 'h2',
}: {
  event: RegistrationSelfDTO['event'] | StaffEventDTO;
  href: string;
  tone: TicketChipTone;
  label: string;
  /** Bağlantının hedefini ekran okuyucuya söyler (ör. "Kapıda görev yap"; WEB-176). */
  action?: string;
  heading?: 'h2' | 'h3';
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
        <Heading className="my-0 text-lg leading-6 font-bold">
          <Link
            href={href}
            aria-label={action ? `${event.title}, ${action}` : undefined}
            data-card-link=""
            className="text-foreground no-underline after:absolute after:inset-0 after:content-[''] hover:underline focus-visible:outline-none"
          >
            {event.title}
          </Link>
        </Heading>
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

/**
 * Görevli satırı kulüp etkinliğinde kapı ekranına (giriş kontrolü kapalıysa da: kapı nedenini ve kime ulaşılacağını
 * söyler; WEB-176), öteki kurumlarda etkinlik sayfasına gider. Görev varsa görevler ve kişisel biletler ayrı başlıklı
 * iki listedir (K11): aynı etkinlikte hem katılımcı hem görevli olan kişide "Kapıda görev yap" ve bilet ayrı satırdır.
 * Görevler ilk sayfaya sığmadıysa (`staffMore`) "Tüm görevlerimi gör" görevli sayfasına gider.
 */
export async function RegistrationList({
  items,
  staff = [],
  staffMore = false,
}: {
  items: readonly RegistrationSelfDTO[];
  staff?: readonly StaffEventDTO[];
  staffMore?: boolean;
}) {
  const t = await getTranslations('tickets.status');
  const sections = await getTranslations('tickets.sections');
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
  const grouped = staff.length > 0;
  const heading = grouped ? 'h3' : 'h2';
  const tickets = (
    <EtkinlikListesi>
      {items.map((r) => (
        <TicketRow
          key={r.registration_id}
          event={r.event}
          href={ticketPath(r.registration_id)}
          heading={heading}
          {...chip(r)}
        />
      ))}
    </EtkinlikListesi>
  );
  if (!grouped) return tickets;
  const sectionTitle = 'mt-0 mb-2 text-base font-bold';
  return (
    <>
      <section aria-labelledby="tickets-staff-title" className="mb-6">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4">
          <h2 id="tickets-staff-title" className={sectionTitle}>
            {sections('staff')}
          </h2>
          {staffMore ? <Link href={MY_STAFF_EVENTS_PATH}>{sections('allStaff')}</Link> : null}
        </div>
        <EtkinlikListesi>
          {staff.map((e) => {
            const door = e.org.kind === 'club';
            return (
              <TicketRow
                key={`staff-${e.event_id}`}
                event={e}
                href={
                  door
                    ? orgPanelPaths('club', e.org.org_id).event(e.event_id).door
                    : eventPath(e.event_id, e.slug)
                }
                tone="bekleme"
                label={t('staff')}
                action={door ? sections('doorAction') : undefined}
                heading={heading}
              />
            );
          })}
        </EtkinlikListesi>
      </section>
      {items.length > 0 ? (
        <section aria-labelledby="tickets-own-title">
          <h2 id="tickets-own-title" className={sectionTitle}>
            {sections('own')}
          </h2>
          {tickets}
        </section>
      ) : null}
    </>
  );
}
