import { getTranslations } from 'next-intl/server';

import { PanelBaslik, PanelSayfa } from '@/components/koro/panel/panel-p2';
import { LinkTabs } from '@/components/ui/link-tabs';
import { ContactRequestListView } from '@/features/contact-requests/components/contact-request-list';
import { companyTitle } from '@/features/company/metadata';
import { fetchMine } from '@/features/me/server/fetch';
import { enumParam, ORG_PAGE_SIZE, type SearchParams, STATUS_PARAM } from '@/features/org/list';
import { openOrgPage, type OrgRouteParams } from '@/features/org/server/context';
import { guardCompanyStudentPage } from '@/features/org/server/guard';
import {
  getListSentContactRequestsUrl,
  type listSentContactRequestsResponse,
} from '@/lib/api/generated/endpoints/messaging/messaging';
import { ListSentContactRequestsStatus } from '@/lib/api/generated/model';

export const generateMetadata = companyTitle('contactRequests');

const STATUSES = Object.values(ListSentContactRequestsStatus);

/**
 * Gönderilen iletişim talepleri (WEB-013 `listSentContactRequests` → WEB-114 koro-design `iletisim-talepleri.html`):
 * durum sekmeleri (Tümü · Yanıt bekliyor · Kabul edildi · Reddedildi · Süresi doldu · Geri çekildi) ve tablo. Yeni
 * talep keşiften (aday profili).
 */
export default async function Page({
  params,
  searchParams,
}: OrgRouteParams & { searchParams: Promise<SearchParams> }) {
  const ctx = await openOrgPage(params, 'company');
  return guardCompanyStudentPage(ctx.org, async () => {
    const status = enumParam(await searchParams, STATUS_PARAM, STATUSES);
    const filter = status ? { status } : {};
    const path = ctx.paths.company.contactRequests;
    const [t, first] = await Promise.all([
      getTranslations('contactRequests'),
      fetchMine<listSentContactRequestsResponse>(
        getListSentContactRequestsUrl(ctx.orgId, { ...filter, limit: ORG_PAGE_SIZE }),
      ),
    ]);
    return (
      <main id="main">
        <PanelSayfa genis>
          <PanelBaslik>{t('list.title')}</PanelBaslik>
          <LinkTabs
            label={t('list.statusFilter')}
            value={status ?? ''}
            className="mb-0"
            items={[
              { value: '', href: path, label: t('list.allStatuses') },
              ...STATUSES.map((value) => ({
                value,
                href: `${path}?${STATUS_PARAM}=${value}`,
                label: t(`statuses.${value}`),
              })),
            ]}
          />
          <ContactRequestListView
            orgId={ctx.orgId}
            userId={ctx.userId}
            filter={filter}
            first={first}
            clearHref={path}
          />
        </PanelSayfa>
      </main>
    );
  });
}
