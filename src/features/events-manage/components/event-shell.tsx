import { getTranslations } from 'next-intl/server';
import type { ReactNode } from 'react';

import { LinkRow } from '@/components/ui/link-row';
import { EventTime } from '@/features/events/components/event-time';
import { eventPath } from '@/features/public/paths';
import { Link } from '@/i18n/navigation';
import type { EventDTO } from '@/lib/api/generated/model';
import type { EventPanelPaths } from '@/lib/routes';

import { EventStatusName } from './event-status';
import { EventTabs } from './event-tabs';

/**
 * Yönetilen etkinliğin çerçevesi (layout): etkinliğin adı, durum, zaman, public sayfa bağlantısı, yönetim sekmeleri.
 * Bütün sekmelerde aynı yerde (WEB-193); sayfanın h1'i şeridin altında bölüm boyunda (`PanelBaslik boy="kucuk"`),
 * Ayrıntılar'da görünmez (ad zaten üstte).
 * `doorOnly` (WEB-176, K10): kulüpte yönetim rolü olmayan etkinlik görevlisi yalnız Kapı sekmesini görür; öteki
 * sekmeler ona 403 olurdu (ipucu, karar Go'nun).
 */
export async function EventShell({
  event,
  paths,
  doorOnly = false,
  children,
}: {
  event: EventDTO;
  paths: EventPanelPaths;
  doorOnly?: boolean;
  children: ReactNode;
}) {
  const t = await getTranslations('eventsManage.nav');
  const door = { href: paths.door, label: t('door') };
  const items = doorOnly
    ? [door]
    : [
        { href: paths.home, label: t('details') },
        { href: paths.form, label: t('form') },
        {
          href: paths.registrations,
          label: event.requires_registration
            ? t('confirmedRegistrations', { count: event.confirmed_count })
            : t('registrations'),
        },
        { href: paths.staff, label: t('staff') },
        door,
        { href: paths.exports, label: t('exports') },
      ];
  return (
    <div className="flex flex-col gap-6">
      {/* Özet de bir landmark içinde (WEB-059, axe `region`): `main` dışında kalan içerik bölgesiz kalmasın. */}
      <section aria-label={event.title} className="flex flex-col gap-1">
        <p className="m-0 panel-baslik-1">{event.title}</p>
        <EventSummary event={event} />
      </section>
      <EventTabs label={t('label')} items={items} />
      {children}
    </div>
  );
}

async function EventSummary({ event }: { event: EventDTO }) {
  const t = await getTranslations('eventsManage.nav');
  return (
    <LinkRow className="m-0 flex flex-wrap items-center gap-x-3">
      <EventStatusName status={event.status} />
      <EventTime value={event.starts_at} timeZone={event.display_timezone} />
      {event.status !== 'draft' ? (
        <Link href={eventPath(event.event_id, event.slug)}>{t('publicPage')}</Link>
      ) : null}
    </LinkRow>
  );
}
