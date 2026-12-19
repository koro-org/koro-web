import { getTranslations } from 'next-intl/server';

import { KartAkisi, PanelBaslik, PanelSayfa } from '@/components/koro/panel/panel-p2';
import { SectionCard } from '@/components/ui/card';
import { loadClub } from '@/features/club/server/club';
import { EditEventForm } from '@/features/events-manage/components/event-form';
import { EventStatusActions } from '@/features/events-manage/components/event-status-actions';
import { openEventPage } from '@/features/events-manage/server/event';
import { orgTitle } from '@/features/org/metadata';
import { guardOrgPage } from '@/features/org/server/guard';
import { publicMediaUrl } from '@/features/public/media';
import { serverEnv } from '@/lib/env';

export const generateMetadata = orgTitle('event');

type Props = { params: Promise<{ locale: string; org: string; etkinlik: string }> };

/** Etkinlik ayrıntıları: durum eylemleri + düzenleme (`updateEvent`, `If-Match`). */
export default async function Page({ params }: Props) {
  return guardOrgPage(async () => {
    const { ctx, event } = await openEventPage(params, 'club');
    const [t, club] = await Promise.all([getTranslations('eventsManage'), loadClub(ctx.orgId)]);
    const coverUrl = publicMediaUrl(
      event.data.cover_public_url,
      serverEnv().KORO_PUBLIC_MEDIA_ORIGIN,
    );
    return (
      <main id="main">
        <PanelSayfa>
          <PanelBaslik>{t('detailsTitle')}</PanelBaslik>
          <KartAkisi className="*:my-0">
            <EventStatusActions
              orgId={ctx.orgId}
              kind="club"
              event={{
                event_id: event.data.event_id,
                status: event.data.status,
                title: event.data.title,
              }}
            />
            <SectionCard aria-labelledby="event-edit-title">
              <h2 id="event-edit-title">{t('editTitle')}</h2>
              <EditEventForm
                orgId={ctx.orgId}
                event={event.data}
                etag={event.etag}
                universityId={club.data.university.university_id}
                coverUrl={coverUrl}
              />
            </SectionCard>
          </KartAkisi>
        </PanelSayfa>
      </main>
    );
  });
}
