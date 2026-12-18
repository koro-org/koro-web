import { getTranslations } from 'next-intl/server';

import { EtkinlikListesi, EtkinlikSatiri } from '@/components/koro/etkinlik-satiri';
import { eventPath } from '@/features/public/paths';
import type { RegistrationSelfDTO, StaffEventDTO } from '@/lib/api/generated/model';
import { orgPanelPaths, ticketPath } from '@/lib/routes';

import { ticketState } from '../ticket-state';
import { TicketChip, type TicketChipTone } from './ticket-chip';

/**
 * Telefonda satır sarar (koro-design `koro-etkinlik-satiri--tam`, 640 altı): ad her satırda tam genişlikte alta iner
 * (metnin uzunluğuna bağlı değil), rozet takvim yaprağının hizasından (76 + 16 px) başlar.
 */
const ROW_WRAP =
  'max-sm:flex-wrap max-sm:gap-y-2 max-sm:[&>[data-slot=etkinlik-satiri-metin]]:mt-2 max-sm:[&>[data-slot=etkinlik-satiri-metin]]:basis-full max-sm:[&>[data-slot=etkinlik-satiri-metin]]:gap-3.5 max-sm:[&>div:last-child]:ml-[92px]';

/**
 * Biletler listesi (koro-design B17 `EtkinlikSatiri`): küçük takvim yaprağı, etkinlik adı (satırın tamamı bilet ve kayıt
 * sayfasına gider), "düzenleyen · yer · saat" ve sağda durum rozeti.
 * Görevli satırı kapı ekranına (kulüpte check-in açıksa), yoksa etkinlik sayfasına gider.
 */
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
        <EtkinlikSatiri
          key={`staff-${e.event_id}`}
          headingLevel={2}
          event={{
            id: e.event_id,
            kind: 'koro',
            href:
              e.org.kind === 'club' && e.checkin_enabled
                ? orgPanelPaths('club', e.org.org_id).event(e.event_id).door
                : eventPath(e.event_id, e.slug),
            title: e.title,
            startsAt: e.starts_at,
            timeZone: e.display_timezone,
            organizer: { name: e.org.name },
            place: e.location_name || undefined,
          }}
          end={<TicketChip tone="bekleme">{t('staff')}</TicketChip>}
          className={ROW_WRAP}
        />
      ))}
      {items.map((r) => {
        const { tone, label } = chip(r);
        return (
          <EtkinlikSatiri
            key={r.registration_id}
            headingLevel={2}
            event={{
              id: r.registration_id,
              kind: 'koro',
              href: ticketPath(r.registration_id),
              title: r.event.title,
              startsAt: r.event.starts_at,
              timeZone: r.event.display_timezone,
              ...(r.event.org ? { organizer: { name: r.event.org.name } } : {}),
              place: r.event.location_name || undefined,
            }}
            end={<TicketChip tone={tone}>{label}</TicketChip>}
            className={ROW_WRAP}
          />
        );
      })}
    </EtkinlikListesi>
  );
}
