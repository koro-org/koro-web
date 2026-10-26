import { getTranslations } from 'next-intl/server';

import { OrgLookup } from '@/features/admin/finance/orgs/components/org-lookup';
import { adminTitle } from '@/features/admin/metadata';
import { canHint } from '@/features/admin/roles';
import { type AdminRouteParams, openAdminPage } from '@/features/admin/server/context';
import { Link } from '@/i18n/navigation';
import { ADMIN_PATHS } from '@/lib/routes';

export const generateMetadata = adminTitle('financeOrgs');

/**
 * Kuruluşların finansı (WEB-017): kulüp/üniversitenin alacaklıları, şirketin hakları. Giriş kimlikle (finans
 * yöneticisinin kuruluş listesi yok); platform yöneticisi kuruluş listesinden gelir.
 */
export default async function Page({ params }: AdminRouteParams) {
  const ctx = await openAdminPage(params);
  const t = await getTranslations('admin.finance.orgs');
  return (
    <main id="main">
      <h1>{t('title')}</h1>
      <p>{t('intro')}</p>
      <OrgLookup />
      <ul>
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
      </ul>
    </main>
  );
}
