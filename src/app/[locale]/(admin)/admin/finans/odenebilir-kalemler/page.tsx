import { getTranslations } from 'next-intl/server';

import { LinkRow } from '@/components/ui/link-row';
import { idParam, PAYEE_PARAM } from '@/features/admin/finance/model';
import { PayableGroups } from '@/features/admin/finance/payouts/components/payable-groups';
import { adminTitle } from '@/features/admin/metadata';
import { type AdminRouteParams, openAdminPage } from '@/features/admin/server/context';
import { guardAdminPage } from '@/features/admin/server/guard';
import { fetchMine } from '@/features/me/server/fetch';
import type { SearchParams } from '@/features/org/list';
import { Link } from '@/i18n/navigation';
import {
  type adminListPayablesResponse,
  getAdminListPayablesUrl,
} from '@/lib/api/generated/endpoints/ledger/ledger';
import { ADMIN_PATHS } from '@/lib/routes';

export const generateMetadata = adminTitle('payables');

/**
 * Hakedişe hazır kalemler (WEB-017; `adminListPayables`, yalnız fin): alacaklı başına; `alacakli` süzgeci yalnız
 * kimlik (alacaklı sayfasından gelinir). Hakediş buradan hazırlanır, başka bir finans yöneticisi onaylar.
 */
export default async function Page({
  params,
  searchParams,
}: AdminRouteParams & { searchParams: Promise<SearchParams> }) {
  await openAdminPage(params);
  return guardAdminPage(async () => {
    const payeeId = idParam(await searchParams, PAYEE_PARAM);
    const [t, list] = await Promise.all([
      getTranslations('admin.finance.payables'),
      fetchMine<adminListPayablesResponse>(
        getAdminListPayablesUrl(payeeId ? { payee_id: payeeId } : {}),
      ),
    ]);
    return (
      <main id="main">
        <LinkRow>
          <Link href={ADMIN_PATHS.finance.payouts}>{t('back')}</Link>
        </LinkRow>
        <h1>{t('title')}</h1>
        <p>{t('intro')}</p>
        {payeeId ? (
          <p>
            {t('filtered')} <Link href={ADMIN_PATHS.finance.payables}>{t('showAll')}</Link>
          </p>
        ) : null}
        <PayableGroups groups={list.items} />
      </main>
    );
  });
}
