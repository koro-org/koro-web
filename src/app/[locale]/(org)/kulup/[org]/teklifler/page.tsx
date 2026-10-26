import { getTranslations } from 'next-intl/server';

import { fetchMine } from '@/features/me/server/fetch';
import { OfferingListView } from '@/features/offerings/components/offering-list';
import { OFFERING_STATUSES } from '@/features/offerings/model';
import { FilterNav } from '@/features/org/components/filter-nav';
import { enumParam, ORG_PAGE_SIZE, type SearchParams, STATUS_PARAM } from '@/features/org/list';
import { orgTitle } from '@/features/org/metadata';
import { openOrgPage, type OrgRouteParams } from '@/features/org/server/context';
import { guardOrgPage } from '@/features/org/server/guard';
import { Link } from '@/i18n/navigation';
import {
  getListOrgOfferingsUrl,
  type listOrgOfferingsResponse,
} from '@/lib/api/generated/endpoints/catalog/catalog';

export const generateMetadata = orgTitle('offerings');

/** Kulübün teklifleri/paketleri (`listOrgOfferings`, taslaklar dahil; WEB-012). Süzgeç Go'nun durum değerleri. */
export default async function Page({
  params,
  searchParams,
}: OrgRouteParams & { searchParams: Promise<SearchParams> }) {
  const ctx = await openOrgPage(params, 'club');
  return guardOrgPage(async () => {
    const search = await searchParams;
    const status = enumParam(search, STATUS_PARAM, OFFERING_STATUSES);
    const [t, first] = await Promise.all([
      getTranslations('offerings'),
      fetchMine<listOrgOfferingsResponse>(
        getListOrgOfferingsUrl(ctx.orgId, { limit: ORG_PAGE_SIZE, ...(status ? { status } : {}) }),
      ),
    ]);
    return (
      <main id="main">
        <h1>{t('list.title')}</h1>
        <p>{t('list.intro')}</p>
        <p>
          <Link href={ctx.paths.newOffering}>{t('list.new')}</Link>
        </p>
        <FilterNav
          label={t('list.statusFilter')}
          path={ctx.paths.offerings}
          name={STATUS_PARAM}
          current={status}
          options={[
            { label: t('list.allStatuses') },
            ...OFFERING_STATUSES.map((value) => ({ value, label: t(`statuses.${value}`) })),
          ]}
        />
        <OfferingListView orgId={ctx.orgId} kind={ctx.kind} status={status} first={first} />
      </main>
    );
  });
}
