import { getTranslations } from 'next-intl/server';
import type { ReactNode } from 'react';

import { PathNav } from '@/components/path-nav';
import { LinkRow } from '@/components/ui/link-row';
import { EventTime } from '@/features/events/components/event-time';
import { eventPath } from '@/features/public/paths';
import { Link } from '@/i18n/navigation';
import type { EventDTO } from '@/lib/api/generated/model';
import type { EventPanelPaths } from '@/lib/routes';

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
    { href: paths.registrations, label: t('registrations') },
    { href: paths.staff, label: t('staff') },
    { href: paths.door, label: t('door') },
    { href: paths.exports, label: t('exports') },
  ];
  return (
    <>
      {/* Özet de bir landmark içinde (WEB-059, axe `region`): `main` dışında kalan içerik bölgesiz kalmasın. */}
      <section aria-labelledby={`event-shell-${event.event_id}`}>
        <p>
          <strong id={`event-shell-${event.event_id}`}>{event.title}</strong> ·{' '}
          <EventStatusName status={event.status} /> ·{' '}
          <EventTime value={event.starts_at} timeZone={event.display_timezone} />
        </p>
        {event.status !== 'draft' ? (
          <LinkRow>
            <Link href={eventPath(event.event_id, event.slug)}>{t('publicPage')}</Link>
          </LinkRow>
        ) : null}
      </section>
      <PathNav label={t('label')} items={items} />
      {children}
    </>
  );
}
