import { getTranslations } from 'next-intl/server';

import { PanelBaslik, PanelSayfa } from '@/components/koro/panel/panel-p2';
import { YoneticiyeAcik } from '@/components/koro/panel/sayfa';
import { companyAdminHint } from '@/features/company/roles';
import { CompanyInvoiceFilter } from '@/features/invoices/components/company-invoice-filter';
import { CompanyInvoiceTable } from '@/features/invoices/components/company-invoices';
import {
  DIRECTION_PARAM,
  INVOICE_DIRECTIONS,
  INVOICE_KINDS,
  INVOICE_STATUSES,
  KIND_PARAM,
} from '@/features/invoices/model';
import { fetchMine } from '@/features/me/server/fetch';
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
 * Finans: Faturalar (WEB-013 `listOrgInvoices` → WEB-114 koro-design `finans.html`): başlık "Finans", sekmeler kabukta
 * (Faturalar · Fatura bilgileri), yön/tür/durum süzgeci (Go'nun enum değerleri, adreste) ve tablo. Recruiter'a "yalnız
 * yöneticilere açık" ekranı (satın alma ekranları; Go zaten 403 döner).
 */
export default async function Page({
  params,
  searchParams,
}: OrgRouteParams & { searchParams: Promise<SearchParams> }) {
  const ctx = await openOrgPage(params, 'company');
  return guardOrgPage(async () => {
    const t = await getTranslations('company.finance');
    if (!companyAdminHint(ctx.role)) {
      return (
        <main id="main">
          <PanelSayfa genis>
            <YoneticiyeAcik page={t('title')} homeHref={ctx.paths.home} />
          </PanelSayfa>
        </main>
      );
    }
    const search = await searchParams;
    const direction = enumParam(search, DIRECTION_PARAM, INVOICE_DIRECTIONS);
    const kind = enumParam(search, KIND_PARAM, INVOICE_KINDS);
    const status = enumParam(search, STATUS_PARAM, INVOICE_STATUSES);
    const filter = {
      ...(direction ? { direction } : {}),
      ...(kind ? { kind } : {}),
      ...(status ? { status } : {}),
    };
    const first = await fetchMine<listOrgInvoicesResponse>(
      getListOrgInvoicesUrl(ctx.orgId, { ...filter, limit: ORG_PAGE_SIZE }),
    );
    return (
      <main id="main">
        <PanelSayfa genis>
          <PanelBaslik>{t('title')}</PanelBaslik>
          <CompanyInvoiceFilter direction={direction} kind={kind} status={status} />
          <CompanyInvoiceTable
            orgId={ctx.orgId}
            filter={filter}
            first={first}
            clearHref={ctx.paths.invoices}
          />
        </PanelSayfa>
      </main>
    );
  });
}
