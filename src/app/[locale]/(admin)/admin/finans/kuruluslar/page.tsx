import { getTranslations } from 'next-intl/server';

import { SectionCard } from '@/components/ui/card';
import { LinkList } from '@/components/ui/link-row';
import { AdminPage } from '@/features/admin/components/admin-page';
import { OrgLookup } from '@/features/admin/finance/orgs/components/org-lookup';
import {
  type PayeeSearchBody,
  PayeeListView,
  PayeeSearch,
} from '@/features/admin/finance/payees/components/payee-search';
import { mapPage, toPayeeSearchRow } from '@/features/admin/finance/view';
import { ADMIN_PAGE_SIZE } from '@/features/admin/list';
import { adminTitle } from '@/features/admin/metadata';
import { canHint } from '@/features/admin/roles';
import { type AdminRouteParams, openAdminPage } from '@/features/admin/server/context';
import { guardAdminPage } from '@/features/admin/server/guard';
import { fetchMine } from '@/features/me/server/fetch';
import { FilterNav } from '@/features/org/components/filter-nav';
import { enumParam, type SearchParams, STATUS_PARAM } from '@/features/org/list';
import { Link } from '@/i18n/navigation';
import {
  type adminQueryPayeesResponse,
  getAdminQueryPayeesUrl,
} from '@/lib/api/generated/endpoints/parties/parties';
import { AdminQueryPayeesBody } from '@/lib/api/generated/zod/parties/parties.zod';
import { ADMIN_PATHS } from '@/lib/routes';

export const generateMetadata = adminTitle('financeOrgs');

const STATUSES = AdminQueryPayeesBody.shape.status.unwrap().options;

/**
 * Kuruluşların finansı (WEB-017, WEB-021): bütün kuruluşların alacaklıları (`adminQueryPayees` POST gövdesi, BE-129;
 * durum süzgeci adreste, Go enum'u), unvan/vergi numarası araması bellekte (`PayeeSearch`) ve kuruluşu kimliğiyle açma
 * (şirketin hakları için; finans yöneticisinin kuruluş listesi yok, platform yöneticisi kuruluş listesinden gelir).
 */
export default async function Page({
  params,
  searchParams,
}: AdminRouteParams & { searchParams: Promise<SearchParams> }) {
  const ctx = await openAdminPage(params);
  return guardAdminPage(async () => {
    const search = await searchParams;
    const status = enumParam(search, STATUS_PARAM, STATUSES);
    const query: PayeeSearchBody = status ? { status } : {};
    const [t, tStatus, payees] = await Promise.all([
      getTranslations('admin.finance.orgs'),
      getTranslations('payees.statuses'),
      fetchMine<adminQueryPayeesResponse>(getAdminQueryPayeesUrl(), {
        search: { ...query, limit: ADMIN_PAGE_SIZE },
      }),
    ]);
    return (
      <AdminPage title={t('title')} intro={t('intro')}>
        <OrgLookup />
        <LinkList>
          <li>
            <Link href={ADMIN_PATHS.finance.bankAccounts}>{t('bankAccountsLink')}</Link>
          </li>
          <li>
            <Link href={ADMIN_PATHS.finance.payouts}>{t('payoutsLink')}</Link>
          </li>
          {canHint(ctx.roles, 'orgList') ? (
            <li>
              <Link href={ADMIN_PATHS.orgs}>{t('orgsLink')}</Link>
            </li>
          ) : null}
        </LinkList>
        <SectionCard aria-labelledby="finance-payees-title">
          <h2 id="finance-payees-title">{t('allPayeesTitle')}</h2>
          <FilterNav
            label={t('payeeStatusFilter')}
            path={ADMIN_PATHS.finance.orgs}
            name={STATUS_PARAM}
            current={status}
            options={[
              { label: t('allStatuses') },
              ...STATUSES.map((value) => ({ value, label: tStatus(value) })),
            ]}
          />
          <PayeeListView
            key={JSON.stringify(query)}
            params={query}
            first={mapPage(payees, toPayeeSearchRow)}
          />
        </SectionCard>
        <PayeeSearch id="finance-payee-search" />
      </AdminPage>
    );
  });
}
