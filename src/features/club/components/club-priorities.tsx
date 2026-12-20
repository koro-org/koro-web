import { getTranslations } from 'next-intl/server';

import { YalinKart } from '@/components/koro/panel/panel-p2';
import { LinkRow } from '@/components/ui/link-row';
import { EventTime } from '@/features/events/components/event-time';
import { STATUS_PARAM } from '@/features/org/list';
import { Link } from '@/i18n/navigation';
import type { ClubDTOJoinPolicy } from '@/lib/api/generated/model';
import type { OrgPanelPaths } from '@/lib/routes';

import { isOngoing } from '../next-event';
import type { NextEvent } from '../server/overview';

/**
 * Kulüp paneli genel bakışının ilk kartları (WEB-177, `kulup-panel`): sıradaki etkinlik (ad, tarih, onaylı kayıt,
 * kayıtlar bağlantısı) ve bekleyen katılma talepleri. İstatistik döneminden bağımsızdır; dönem dışındaki yaklaşan
 * etkinlik kaybolmaz. Yalnız yönetim görünümünde çizilir (ipucu; okumalar Go'da yetkilendirilir).
 *
 * - `next`: `null` = okunamadı → bölüm yok ("yaklaşan etkinlik yok" denmez).
 * - `pending`: `getClubStats.members.pending_requests` (şu anki talepler); `null` = istatistik okunamadı → sayısız
 *   bağlantı. Açık katılımlı kulüpte talep yoksa bölüm çizilmez.
 */
export async function ClubPriorities({
  paths,
  next,
  pending,
  joinPolicy,
  now,
}: {
  paths: OrgPanelPaths;
  next: NextEvent | null;
  pending: number | null;
  joinPolicy: ClubDTOJoinPolicy;
  now: Date;
}) {
  const t = await getTranslations('club.overview');
  const showPending = (pending ?? 0) > 0 || joinPolicy === 'approval';
  const pendingHref = { pathname: paths.members, query: { [STATUS_PARAM]: 'pending' } };
  return (
    <>
      {next ? (
        <YalinKart aria-labelledby="club-next-event">
          <h2 id="club-next-event" className="m-0">
            {t('next.title')}
          </h2>
          {next.state === 'found' ? (
            <NextEventBody paths={paths} next={next} now={now} />
          ) : (
            <>
              <p className="m-0">{t('next.none')}</p>
              <LinkRow className="m-0">
                <Link href={paths.events}>{t('next.events')}</Link>
              </LinkRow>
            </>
          )}
        </YalinKart>
      ) : null}
      {showPending ? (
        <YalinKart aria-labelledby="club-pending-requests">
          <h2 id="club-pending-requests" className="m-0">
            {t('pending.title')}
          </h2>
          {pending === null ? null : (
            <p className="m-0">
              {pending > 0 ? t('pending.count', { count: pending }) : t('pending.none')}
            </p>
          )}
          {pending === 0 ? null : (
            <LinkRow className="m-0">
              <Link href={pendingHref}>
                {pending === null ? t('pendingRequests') : t('pending.link')}
              </Link>
            </LinkRow>
          )}
        </YalinKart>
      ) : null}
    </>
  );
}

async function NextEventBody({
  paths,
  next,
  now,
}: {
  paths: OrgPanelPaths;
  next: Extract<NextEvent, { state: 'found' }>;
  now: Date;
}) {
  const t = await getTranslations('club.overview.next');
  const { event, confirmed } = next;
  const eventPaths = paths.event(event.event_id);
  return (
    <>
      <p className="m-0 text-lg font-semibold">
        <Link href={eventPaths.home}>{event.title}</Link>
      </p>
      <p className="m-0">
        {isOngoing(event, now) ? <>{t('ongoing')} · </> : null}
        <EventTime value={event.starts_at} timeZone={event.display_timezone} />
      </p>
      {event.requires_registration ? (
        <>
          {confirmed === undefined ? null : (
            <p className="m-0">
              {event.capacity
                ? t('confirmedOf', { count: confirmed, capacity: event.capacity })
                : t('confirmed', { count: confirmed })}
            </p>
          )}
          <LinkRow className="m-0">
            <Link href={eventPaths.registrations}>{t('registrations')}</Link>
          </LinkRow>
        </>
      ) : (
        <p className="m-0">{t('noRegistration')}</p>
      )}
    </>
  );
}
