import { getTranslations } from 'next-intl/server';

import { EventTime } from '@/features/events/components/event-time';
import { Link } from '@/i18n/navigation';
import type { EventCardDTO } from '@/lib/api/generated/model';
import { orgPanelPaths, type PanelKind } from '@/lib/routes';

import { EventStatusName } from './event-status';

/** Org'un etkinlikleri (`listOrgEvents`, taslaklar dahil; başlangıca göre). Kişisel veri yok. */
export async function OrgEventList({
  orgId,
  kind,
  items,
}: {
  orgId: string;
  kind: PanelKind;
  items: readonly EventCardDTO[];
}) {
  const t = await getTranslations('eventsManage');
  if (items.length === 0) return <p>{t('list.empty')}</p>;
  return (
    <ul>
      {items.map((e) => (
        <li key={e.event_id}>
          <article aria-labelledby={`event-${e.event_id}`}>
            <h2 id={`event-${e.event_id}`}>
              <Link href={orgPanelPaths(kind, orgId).event(e.event_id).home}>{e.title}</Link>
            </h2>
            <p>
              <EventStatusName status={e.status} /> ·{' '}
              <EventTime value={e.starts_at} timeZone={e.display_timezone} /> ·{' '}
              {t(`form.visibilities.${e.visibility}`)}
            </p>
          </article>
        </li>
      ))}
    </ul>
  );
}
