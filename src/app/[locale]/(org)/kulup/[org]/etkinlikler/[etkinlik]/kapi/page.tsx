import { getTranslations } from 'next-intl/server';

import { Ikincil, PanelBaslik, PanelSayfa } from '@/components/koro/panel/panel-p2';
import { Notice } from '@/components/ui/notice';
import { CheckinDesk } from '@/features/checkin/components/checkin-desk';
import { CheckinListView } from '@/features/checkin/components/checkin-list';
import { CheckinStats } from '@/features/checkin/components/checkin-stats';
import { DoorClosed } from '@/features/checkin/components/door-closed';
import { FinalizeAttendance } from '@/features/checkin/components/finalize-attendance';
import { doorRole, doorView } from '@/features/checkin/door';
import { openEventPage } from '@/features/events-manage/server/event';
import { fetchMine } from '@/features/me/server/fetch';
import { ORG_PAGE_SIZE } from '@/features/org/list';
import { orgTitle } from '@/features/org/metadata';
import { guardOrgPage } from '@/features/org/server/guard';
import {
  getGetCheckinStatsUrl,
  type getCheckinStatsResponse,
  getListCheckinsUrl,
  type listCheckinsResponse,
} from '@/lib/api/generated/endpoints/events/events';

export const generateMetadata = orgTitle('door');

type Props = { params: Promise<{ locale: string; org: string; etkinlik: string }> };

/**
 * Kapı (WEB-010): elle kod girişi, sayaç, son okutmalar (geçersiz kılma) ve yoklamayı kesinleştirme. Etkinlik
 * görevlileri de açar (Go `E` hücreleri); diğer sekmeler onlara 403 olur. Kamera ile QR okuma bu sürümde yok.
 * Kuruluş askıdayken kapı açık kalır ama ad göstermez (BE-251).
 *
 * WEB-176 (K10): kapı kapalıysa kod formu çizilmez, neden ve kimin açacağı yazılır. Yalnız okutma yetkisi olan
 * görevli geçersiz kılma ve yoklama eylemlerini görmez; yoklama yöneticiye yalnız etkinlik bittikten sonra sunulur.
 * Yetki ipucudur (`doorView`), karar her istekte Go'nundur.
 *
 * WEB-184: yetki `getEvent.door_access`'ten (BE-281; etkinlik bittikten sonra da dolu), yoklamanın kesinleştiği an
 * `attendance_finalized_at`'ten okunur. Kesinleşmiş yoklamada form, geçersiz kılma ve yoklama düğmesi çizilmez.
 */
export default async function Page({ params }: Props) {
  return guardOrgPage(async () => {
    const { ctx, event, paths } = await openEventPage(params, 'club');
    const id = event.data.event_id;
    const [t, stats, checkins] = await Promise.all([
      getTranslations('checkin'),
      fetchMine<getCheckinStatsResponse>(getGetCheckinStatsUrl(id)),
      fetchMine<listCheckinsResponse>(
        getListCheckinsUrl(id, { limit: ORG_PAGE_SIZE, sort: '-scanned_at' }),
      ),
    ]);
    const role = doorRole(ctx.role, event.data);
    const view = doorView(event.data, role.access, new Date());
    return (
      <main id="main">
        <PanelSayfa>
          <PanelBaslik boy="kucuk">{t('title')}</PanelBaslik>
          {view.state !== 'open' ? (
            <DoorClosed
              state={view.state}
              access={role.access}
              finalizedAt={event.data.attendance_finalized_at}
              orgName={event.data.org.name}
              detailsHref={paths.home}
            />
          ) : null}
          {ctx.org.status === 'suspended' ? (
            <Notice role="note" className="mb-4">
              {t('namesHidden')}
            </Notice>
          ) : null}
          {view.desk ? (
            <>
              <Ikincil>{t('cameraNote')}</Ikincil>
              <CheckinDesk eventId={id} />
            </>
          ) : null}
          <CheckinStats stats={stats} />
          <CheckinListView eventId={id} first={checkins} canVoid={view.canVoid} />
          {view.finalize === 'now' ? <FinalizeAttendance eventId={id} /> : null}
          {view.finalize === 'later' ? <Ikincil>{t('finalizeLater')}</Ikincil> : null}
        </PanelSayfa>
      </main>
    );
  });
}
