import { getTranslations } from 'next-intl/server';

import { KartAkisi, PanelBaslik, PanelSayfa } from '@/components/koro/panel/panel-p2';
import { EventSummary } from '@/features/events-manage/components/event-shell';
import { loadClub } from '@/features/club/server/club';
import { EditEventForm } from '@/features/events-manage/components/event-form';
import { EventStatusActions } from '@/features/events-manage/components/event-status-actions';
import { openEventPage } from '@/features/events-manage/server/event';
import { loadFormState } from '@/features/events-manage/server/form-state';
import { orgTitle } from '@/features/org/metadata';
import { guardOrgPage } from '@/features/org/server/guard';
import { publicMediaUrl } from '@/features/public/media';
import { serverEnv } from '@/lib/env';

export const generateMetadata = orgTitle('event');

type Props = { params: Promise<{ locale: string; org: string; etkinlik: string }> };

/**
 * Etkinlik ayrıntıları: durum eylemleri + düzenleme (`updateEvent`, `If-Match`). Kayıt isteyen taslakta kayıt formunun
 * durumu da okunur (WEB-177, E8): sıradaki adım "Kayıt formunu hazırla" mı "Etkinliği yayımla" mı.
 */
export default async function Page({ params }: Props) {
  return guardOrgPage(async () => {
    const { ctx, event } = await openEventPage(params, 'club');
    const draftWithForm = event.data.status === 'draft' && event.data.requires_registration;
    const [t, club, form] = await Promise.all([
      getTranslations('eventsManage'),
      loadClub(ctx.orgId),
      draftWithForm ? loadFormState(event.data.event_id) : undefined,
    ]);
    const coverUrl = publicMediaUrl(
      event.data.cover_public_url,
      serverEnv().KORO_PUBLIC_MEDIA_ORIGIN,
    );
    return (
      <main id="main">
        <PanelSayfa>
          <PanelBaslik>{event.data.title}</PanelBaslik>
          <EventSummary event={event.data} />
          <KartAkisi className="*:my-0">
            {event.data.status === 'cancelled' || event.data.status === 'completed' ? (
              <p>{t('form.readOnly')}</p>
            ) : (
              <details>
                <summary className="cursor-pointer py-3 font-semibold text-primary">
                  {t('editTitle')}
                </summary>
                <EditEventForm
                  orgId={ctx.orgId}
                  event={event.data}
                  etag={event.etag}
                  universityId={club.data.university.university_id}
                  coverUrl={coverUrl}
                />
              </details>
            )}
            <EventStatusActions
              orgId={ctx.orgId}
              kind="club"
              event={{
                event_id: event.data.event_id,
                status: event.data.status,
                title: event.data.title,
                requires_registration: event.data.requires_registration,
              }}
              form={form}
            />
          </KartAkisi>
        </PanelSayfa>
      </main>
    );
  });
}
