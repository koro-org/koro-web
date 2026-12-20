import { getTranslations } from 'next-intl/server';
import type { ReactNode } from 'react';

import { PathNav } from '@/components/path-nav';
import { LinkRow } from '@/components/ui/link-row';
import { EventTime } from '@/features/events/components/event-time';
import { eventPath } from '@/features/public/paths';
import { Link } from '@/i18n/navigation';
import type { EventDTO } from '@/lib/api/generated/model';
import type { EventPanelPaths } from '@/lib/routes';

import { EventSubpageContext } from './event-subpage-context';
import { EventStatusName } from './event-status';

/** Yönetilen etkinliğin çerçevesi (layout): başlık, durum, zaman, public sayfa bağlantısı, yönetim sekmeleri. */
export async function EventShell({
  event,
  paths,
  children,
}: {
  event: EventDTO;
  paths: EventPanelPaths;
  children: ReactNode;
}) {
  const t = await getTranslations('eventsManage.nav');
  const items = [
    { href: paths.home, label: t('details') },
    { href: paths.form, label: t('form') },
    {
      href: paths.registrations,
      label: event.requires_registration
        ? t('confirmedRegistrations', { count: event.confirmed_count })
        : t('registrations'),
    },
    { href: paths.staff, label: t('staff') },
    { href: paths.door, label: t('door') },
    { href: paths.exports, label: t('exports') },
  ];
  return (
    <>
      {/* Özet de bir landmark içinde (WEB-059, axe `region`): `main` dışında kalan içerik bölgesiz kalmasın. */}
      <EventSubpageContext>
        <section aria-label={event.title}>
          <strong>{event.title}</strong>
          <EventSummary event={event} />
        </section>
      </EventSubpageContext>
      <PathNav label={t('label')} items={items} />
      {children}
    </>
  );
}

export async function EventSummary({ event }: { event: EventDTO }) {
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
