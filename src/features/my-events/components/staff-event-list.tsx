import { getTranslations } from 'next-intl/server';

import { EventTime } from '@/features/events/components/event-time';
import { eventPath } from '@/features/public/paths';
import { Link } from '@/i18n/navigation';
import type { StaffEventDTO } from '@/lib/api/generated/model';
import { orgPanelPaths } from '@/lib/routes';

/**
 * Kapısında görevli olduğum etkinlikler (`listMyStaffEvents`): kapı yetkisi (okutma / yönetim) ve check-in açık mı.
 * Kapı ekranı (elle kod girişi) kulüp panelinde (WEB-010; görevli de açar, Go `E` hücreleri); üniversite paneli
 * gelince onun kapısı da bağlanır. Yetki her taramada Go'da.
 */
export async function StaffEventList({ items }: { items: StaffEventDTO[] }) {
  const t = await getTranslations('myEvents.staff');
  return (
    <ul>
      {items.map((e) => (
        <li key={e.event_id}>
          <article>
            <h2>
              <Link href={eventPath(e.event_id, e.slug)}>{e.title}</Link>
            </h2>
            <p>
              <EventTime value={e.starts_at} timeZone={e.display_timezone} />
              {e.location_name ? ` · ${e.location_name}` : null}
            </p>
            <p>{e.org.name}</p>
            <dl>
              <dt>{t('doorAccess')}</dt>
              <dd>{t(`doorAccesses.${e.door_access}`)}</dd>
              <dt>{t('checkin')}</dt>
              <dd>{t(e.checkin_enabled ? 'checkinOn' : 'checkinOff')}</dd>
            </dl>
            {e.org.kind === 'club' && e.checkin_enabled ? (
              <p>
                <Link href={orgPanelPaths('club', e.org.org_id).event(e.event_id).door}>
                  {t('doorLink')}
                </Link>
              </p>
            ) : null}
          </article>
        </li>
      ))}
    </ul>
  );
}
