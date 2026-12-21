import { getTranslations } from 'next-intl/server';

import { PanelBaslik, PanelSayfa } from '@/components/koro/panel/panel-p2';
import { StaffManager } from '@/features/events-manage/components/staff-manager';
import { openEventPage } from '@/features/events-manage/server/event';
import { fetchMine } from '@/features/me/server/fetch';
import { orgTitle } from '@/features/org/metadata';
import { guardOrgPage } from '@/features/org/server/guard';
import {
  getListEventStaffUrl,
  type listEventStaffResponse,
} from '@/lib/api/generated/endpoints/events/events';

export const generateMetadata = orgTitle('staff');

type Props = { params: Promise<{ locale: string; org: string; etkinlik: string }> };

/** Etkinlik görevlileri (`listEventStaff` + ekle/çıkar/rol; WEB-010). */
export default async function Page({ params }: Props) {
  return guardOrgPage(async () => {
    const { event } = await openEventPage(params, 'club');
    const id = event.data.event_id;
    const [t, staff] = await Promise.all([
      getTranslations('eventsManage.staff'),
      fetchMine<listEventStaffResponse>(getListEventStaffUrl(id)),
    ]);
    return (
      <main id="main">
        <PanelSayfa>
          <PanelBaslik boy="kucuk">{t('title')}</PanelBaslik>
          <StaffManager eventId={id} staff={staff.items} />
        </PanelSayfa>
      </main>
    );
  });
}
