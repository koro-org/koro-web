import { notFound } from 'next/navigation';

import { KartAkisi, PanelSayfa } from '@/components/koro/panel/panel-p2';
import { OrgRegistrationDetail } from '@/features/events-manage/components/registration-detail';
import { RegistrationActions } from '@/features/events-manage/components/registration-actions';
import { openEventPage } from '@/features/events-manage/server/event';
import { fetchMine } from '@/features/me/server/fetch';
import { loadFormForLabels } from '@/features/my-events/server/form';
import { orgTitle } from '@/features/org/metadata';
import { guardOrgPage } from '@/features/org/server/guard';
import {
  type getEventRegistrationResponse,
  getGetEventRegistrationUrl,
} from '@/lib/api/generated/endpoints/events/events';
import { isUuid } from '@/lib/ids';

export const generateMetadata = orgTitle('registration');

type Props = { params: Promise<{ locale: string; org: string; etkinlik: string; kayit: string }> };

/**
 * Kayıt ayrıntısı (`getEventRegistration`; WEB-010): yanıtlar ve — yalnız Go döndürürse — özel nitelikli yanıtlar.
 * Sunucuda, önbelleksiz; istemci bileşenine yalnız kayıt kimliği ve durumu geçer (eylemler).
 */
export default async function Page({ params }: Props) {
  return guardOrgPage(async () => {
    const { event } = await openEventPage(params, 'club');
    const { kayit } = await params;
    if (!isUuid(kayit)) notFound();
    const id = event.data.event_id;
    const [registration, form] = await Promise.all([
      fetchMine<getEventRegistrationResponse>(getGetEventRegistrationUrl(id, kayit)),
      loadFormForLabels(id),
    ]);
    return (
      <main id="main">
        <PanelSayfa>
          <KartAkisi className="*:my-0">
            <OrgRegistrationDetail registration={registration} form={form} />
            <RegistrationActions
              eventId={id}
              registration={{
                registration_id: registration.registration_id,
                status: registration.status,
              }}
              manual={event.data.registration_mode === 'manual'}
            />
          </KartAkisi>
        </PanelSayfa>
      </main>
    );
  });
}
