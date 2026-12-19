import { getTranslations } from 'next-intl/server';
import { notFound } from 'next/navigation';

import { SectionCard } from '@/components/ui/card';
import { CardList, CardListItem } from '@/components/ui/card-list';
import { LinkRow } from '@/components/ui/link-row';
import { AdminPage } from '@/features/admin/components/admin-page';
import {
  AdminEntitlementList,
  GrantEntitlementForm,
} from '@/features/admin/finance/entitlements/components/entitlement-admin';
import { ORG_PARAM } from '@/features/admin/finance/model';
import { CreatePayeeForm } from '@/features/admin/finance/payees/components/payee-admin';
import { ADMIN_PAGE_SIZE } from '@/features/admin/list';
import { adminTitle } from '@/features/admin/metadata';
import { canHint } from '@/features/admin/roles';
import { type AdminRouteParams, openAdminPage } from '@/features/admin/server/context';
import { guardAdminPage } from '@/features/admin/server/guard';
import { EntitlementAvailability } from '@/features/entitlements/components/availability';
import { fetchMine } from '@/features/me/server/fetch';
import { PayeeSummary } from '@/features/payees/components/payee-summary';
import { loadPayees } from '@/features/payees/server/payees';
import { Link } from '@/i18n/navigation';
import {
  getListOrgEntitlementsUrl,
  type listOrgEntitlementsResponse,
} from '@/lib/api/generated/endpoints/entitlements/entitlements';
import { getGetOrgUrl, type getOrgResponse } from '@/lib/api/generated/endpoints/orgs/orgs';
import { isUuid } from '@/lib/ids';
import { ADMIN_PATHS } from '@/lib/routes';

export const generateMetadata = adminTitle('financeOrg');

const F = ADMIN_PATHS.finance;

/**
 * Kuruluşun finansı (WEB-017): kulüp ve üniversitede alacaklılar (WEB-012 okuyucusu ve özeti; bakiye Go'nun defterinden,
 * hesap yalnız maskeli) + yeni alacaklı; şirkette haklar (kalan kota Go'nun) + hak verme/geri alma ve siparişler.
 * Org türü `getOrg`'dan; diğer türlerde finans bölümü yok.
 */
export default async function Page({ params }: AdminRouteParams<{ kurulus: string }>) {
  const ctx = await openAdminPage(params);
  const { kurulus } = await params;
  if (!isUuid(kurulus)) notFound();
  return guardAdminPage(async () => {
    const [t, tKind, org] = await Promise.all([
      getTranslations('admin.finance.orgs'),
      getTranslations('admin.orgKinds'),
      fetchMine<getOrgResponse>(getGetOrgUrl(kurulus)),
    ]);
    const seller = org.kind === 'club' || org.kind === 'university';
    const company = org.kind === 'company';
    const [payees, entitlements] = await Promise.all([
      seller ? loadPayees(kurulus) : null,
      company
        ? fetchMine<listOrgEntitlementsResponse>(
            getListOrgEntitlementsUrl(kurulus, { limit: ADMIN_PAGE_SIZE }),
          )
        : null,
    ]);
    const canManage = canHint(ctx.roles, 'payeeManage');
    return (
      <AdminPage
        title={t('orgTitle', { name: org.name })}
        back={{ href: F.orgs, label: t('back') }}
      >
        <p>{tKind.has(org.kind) ? tKind(org.kind) : org.kind}</p>
        {canHint(ctx.roles, 'orgList') ? (
          <LinkRow>
            <Link href={ADMIN_PATHS.org(kurulus)}>{t('orgAdminLink')}</Link>
          </LinkRow>
        ) : null}
        {payees ? (
          <section aria-labelledby="finance-org-payees-title">
            <h2 id="finance-org-payees-title">{t('payeesTitle')}</h2>
            {payees.length === 0 ? <p>{t('noPayees')}</p> : null}
            <CardList>
              {payees.map(({ payee, balance }) => (
                <CardListItem key={payee.payee_id}>
                  <PayeeSummary
                    payee={payee}
                    balance={balance}
                    href={F.payee(kurulus, payee.payee_id)}
                    headingLevel={3}
                  />
                </CardListItem>
              ))}
            </CardList>
            {canManage ? <CreatePayeeForm orgId={kurulus} /> : null}
          </section>
        ) : null}
        {entitlements ? (
          <SectionCard aria-labelledby="finance-org-entitlements-title">
            <h2 id="finance-org-entitlements-title">{t('entitlementsTitle')}</h2>
            <EntitlementAvailability available={entitlements.available} />
            <AdminEntitlementList
              orgId={kurulus}
              first={entitlements}
              canManage={canHint(ctx.roles, 'entitlementManage')}
            />
            {canHint(ctx.roles, 'entitlementManage') ? (
              <GrantEntitlementForm orgId={kurulus} />
            ) : null}
            <LinkRow>
              <Link href={{ pathname: F.orders, query: { [ORG_PARAM]: kurulus } }}>
                {t('ordersLink')}
              </Link>
            </LinkRow>
          </SectionCard>
        ) : null}
        {!seller && !company ? <p>{t('noFinance')}</p> : null}
      </AdminPage>
    );
  });
}
