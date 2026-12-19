import { getTranslations } from 'next-intl/server';

import { Ikincil, PanelBaslik, PanelSayfa } from '@/components/koro/panel/panel-p2';
import { Notice } from '@/components/ui/notice';
import { CheckinDesk } from '@/features/checkin/components/checkin-desk';
import { CheckinListView } from '@/features/checkin/components/checkin-list';
import { CheckinStats } from '@/features/checkin/components/checkin-stats';
import { FinalizeAttendance } from '@/features/checkin/components/finalize-attendance';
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
 */
export default async function Page({ params }: Props) {
  return guardOrgPage(async () => {
    const { ctx, event } = await openEventPage(params, 'club');
    const id = event.data.event_id;
    const [t, stats, checkins] = await Promise.all([
      getTranslations('checkin'),
      fetchMine<getCheckinStatsResponse>(getGetCheckinStatsUrl(id)),
      fetchMine<listCheckinsResponse>(
        getListCheckinsUrl(id, { limit: ORG_PAGE_SIZE, sort: '-scanned_at' }),
      ),
    ]);
    return (
      <main id="main">
        <PanelSayfa>
          <PanelBaslik>{t('title')}</PanelBaslik>
          {!event.data.checkin_enabled ? (
            <Notice role="status" variant="warning" className="mb-4">
              {t('disabled')}
            </Notice>
          ) : null}
          {ctx.org.status === 'suspended' ? (
            <Notice role="note" className="mb-4">
              {t('namesHidden')}
            </Notice>
          ) : null}
          <Ikincil>{t('cameraNote')}</Ikincil>
          <CheckinDesk eventId={id} />
          <CheckinStats stats={stats} />
          <CheckinListView eventId={id} first={checkins} />
          <FinalizeAttendance eventId={id} />
        </PanelSayfa>
      </main>
    );
  });
}
