import { getTranslations } from 'next-intl/server';

import { InvoiceListView } from '@/features/invoices/components/invoice-list';
import {
  DIRECTION_PARAM,
  INVOICE_DIRECTIONS,
  INVOICE_KINDS,
  INVOICE_STATUSES,
  KIND_PARAM,
} from '@/features/invoices/model';
import { fetchMine } from '@/features/me/server/fetch';
import { FilterNav } from '@/features/org/components/filter-nav';
import { enumParam, ORG_PAGE_SIZE, type SearchParams, STATUS_PARAM } from '@/features/org/list';
import { orgTitle } from '@/features/org/metadata';
import { openOrgPage, type OrgRouteParams } from '@/features/org/server/context';
import { guardOrgPage } from '@/features/org/server/guard';
import {
  getListOrgInvoicesUrl,
  type listOrgInvoicesResponse,
} from '@/lib/api/generated/endpoints/billing/billing';

export const generateMetadata = orgTitle('invoices');

/**
 * Şirketin faturaları (WEB-013; `listOrgInvoices`, WEB-012'nin ortak fatura bileşenleri): aldığı hizmet faturaları ve
 * Koro'nun ücret faturası; yön, tür ve durum süzgeçleri (Go'nun enum değerleri).
 */
export default async function Page({
  params,
  searchParams,
}: OrgRouteParams & { searchParams: Promise<SearchParams> }) {
  const ctx = await openOrgPage(params, 'company');
  return guardOrgPage(async () => {
    const search = await searchParams;
    const direction = enumParam(search, DIRECTION_PARAM, INVOICE_DIRECTIONS);
    const kind = enumParam(search, KIND_PARAM, INVOICE_KINDS);
    const status = enumParam(search, STATUS_PARAM, INVOICE_STATUSES);
    const filter = {
      ...(direction ? { direction } : {}),
      ...(kind ? { kind } : {}),
      ...(status ? { status } : {}),
    };
    const [t, tCompany, first] = await Promise.all([
      getTranslations('invoices'),
      getTranslations('purchases.invoices'),
      fetchMine<listOrgInvoicesResponse>(
        getListOrgInvoicesUrl(ctx.orgId, { ...filter, limit: ORG_PAGE_SIZE }),
      ),
    ]);
    const query = { [DIRECTION_PARAM]: direction, [KIND_PARAM]: kind, [STATUS_PARAM]: status };
    return (
      <main id="main">
        <h1>{t('title')}</h1>
        <p>{tCompany('intro')}</p>
        <FilterNav
          label={t('directionFilter')}
          path={ctx.paths.invoices}
          name={DIRECTION_PARAM}
          current={direction}
          query={query}
          options={[
            { label: t('allDirections') },
            ...INVOICE_DIRECTIONS.map((value) => ({ value, label: t(`directions.${value}`) })),
          ]}
        />
        <FilterNav
          label={t('kindFilter')}
          path={ctx.paths.invoices}
          name={KIND_PARAM}
          current={kind}
          query={query}
          options={[
            { label: t('allKinds') },
            ...INVOICE_KINDS.map((value) => ({ value, label: t(`kinds.${value}`) })),
          ]}
        />
        <FilterNav
          label={t('statusFilter')}
          path={ctx.paths.invoices}
          name={STATUS_PARAM}
          current={status}
          query={query}
          options={[
            { label: t('allStatuses') },
            ...INVOICE_STATUSES.map((value) => ({ value, label: t(`statuses.${value}`) })),
          ]}
        />
        <InvoiceListView orgId={ctx.orgId} kind="company" filter={filter} first={first} />
      </main>
    );
  });
}
