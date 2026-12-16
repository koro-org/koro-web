import { getTranslations } from 'next-intl/server';

import { ContactRequestListView } from '@/features/contact-requests/components/contact-request-list';
import { companyTitle } from '@/features/company/metadata';
import { fetchMine } from '@/features/me/server/fetch';
import { FilterNav } from '@/features/org/components/filter-nav';
import { enumParam, ORG_PAGE_SIZE, type SearchParams, STATUS_PARAM } from '@/features/org/list';
import { openOrgPage, type OrgRouteParams } from '@/features/org/server/context';
import { guardOrgPage } from '@/features/org/server/guard';
import { Link } from '@/i18n/navigation';
import {
  getListSentContactRequestsUrl,
  type listSentContactRequestsResponse,
} from '@/lib/api/generated/endpoints/messaging/messaging';
import { ListSentContactRequestsStatus } from '@/lib/api/generated/model';

export const generateMetadata = companyTitle('contactRequests');

const STATUSES = Object.values(ListSentContactRequestsStatus);

/** Gönderilen iletişim talepleri (WEB-013; `listSentContactRequests`), duruma göre süzgeç. Yeni talep keşiften. */
export default async function Page({
  params,
  searchParams,
}: OrgRouteParams & { searchParams: Promise<SearchParams> }) {
  const ctx = await openOrgPage(params, 'company');
  return guardOrgPage(async () => {
    const status = enumParam(await searchParams, STATUS_PARAM, STATUSES);
    const filter = status ? { status } : {};
    const [t, first] = await Promise.all([
      getTranslations('contactRequests'),
      fetchMine<listSentContactRequestsResponse>(
        getListSentContactRequestsUrl(ctx.orgId, { ...filter, limit: ORG_PAGE_SIZE }),
      ),
    ]);
    return (
      <main id="main">
        <h1>{t('list.title')}</h1>
        <p>
          {t('list.intro')}{' '}
          <Link href={ctx.paths.company.discovery}>{t('list.discoveryLink')}</Link>
        </p>
        <FilterNav
          label={t('list.statusFilter')}
          path={ctx.paths.company.contactRequests}
          name={STATUS_PARAM}
          current={status}
          options={[
            { label: t('list.allStatuses') },
            ...STATUSES.map((value) => ({ value, label: t(`statuses.${value}`) })),
          ]}
        />
        <ContactRequestListView orgId={ctx.orgId} filter={filter} first={first} />
      </main>
    );
  });
}
