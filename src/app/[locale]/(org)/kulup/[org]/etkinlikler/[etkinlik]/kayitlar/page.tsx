import { getTranslations } from 'next-intl/server';

import { PanelBant, PanelBaslik } from '@/components/koro/panel/panel-p2';
import { RegistrationListView } from '@/features/events-manage/components/registration-list';
import { toRegistrationRow } from '@/features/events-manage/registrations';
import { openEventPage } from '@/features/events-manage/server/event';
import { fetchMine } from '@/features/me/server/fetch';
import { FilterNav } from '@/features/org/components/filter-nav';
import { KurumListeSayfasi } from '@/features/org/components/kurum-listesi';
import { enumParam, ORG_PAGE_SIZE, type SearchParams, STATUS_PARAM } from '@/features/org/list';
import { orgTitle } from '@/features/org/metadata';
import { guardOrgPage } from '@/features/org/server/guard';
import {
  getListEventRegistrationsUrl,
  type listEventRegistrationsResponse,
} from '@/lib/api/generated/endpoints/events/events';
import { ListEventRegistrationsStatusItem } from '@/lib/api/generated/model';

export const generateMetadata = orgTitle('registrations');

const STATUSES = Object.values(ListEventRegistrationsStatusItem);

type Props = {
  params: Promise<{ locale: string; org: string; etkinlik: string }>;
  searchParams: Promise<SearchParams>;
};

/**
 * Etkinliğin kayıtları (`listEventRegistrations`; WEB-010). Kişisel veri: sunucuda önbelleksiz okunur, istemciye
 * yalnız satır görünümü (ad, üniversite, durum, tarih) verilir; yanıtlar ayrıntı sayfasında.
 */
export default async function Page({ params, searchParams }: Props) {
  return guardOrgPage(async () => {
    const { ctx, event, paths } = await openEventPage(params, 'club');
    const status = enumParam(await searchParams, STATUS_PARAM, STATUSES);
    const id = event.data.event_id;
    const [t, tStatus, page] = await Promise.all([
      getTranslations('eventsManage.registrations'),
      getTranslations('myEvents.statuses'),
      fetchMine<listEventRegistrationsResponse>(
        getListEventRegistrationsUrl(id, {
          limit: ORG_PAGE_SIZE,
          sort: '-created_at',
          ...(status ? { status: [status] } : {}),
        }),
      ),
    ]);
    return (
      <KurumListeSayfasi>
        <PanelBaslik>{t('title')}</PanelBaslik>
        <PanelBant>{t('auditNote')}</PanelBant>
        <FilterNav
          label={t('statusFilter')}
          path={paths.registrations}
          name={STATUS_PARAM}
          current={status}
          options={[
            { label: t('allStatuses') },
            ...STATUSES.map((value) => ({ value, label: tStatus(value) })),
          ]}
        />
        <RegistrationListView
          orgId={ctx.orgId}
          kind="club"
          eventId={id}
          status={status}
          first={{ items: page.items.map(toRegistrationRow), next_cursor: page.next_cursor }}
        />
      </KurumListeSayfasi>
    );
  });
}
