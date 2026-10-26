import { getTranslations } from 'next-intl/server';

import { fetchMine } from '@/features/me/server/fetch';
import { ORG_PAGE_SIZE } from '@/features/org/list';
import { orgTitle } from '@/features/org/metadata';
import { openOrgPage, type OrgRouteParams } from '@/features/org/server/context';
import { guardOrgPage } from '@/features/org/server/guard';
import { PayoutListView } from '@/features/payouts/components/payout-list';
import { toPayoutView } from '@/features/payouts/view';
import { Link } from '@/i18n/navigation';
import {
  getListOrgPayoutsUrl,
  type listOrgPayoutsResponse,
} from '@/lib/api/generated/endpoints/ledger/ledger';

export const generateMetadata = orgTitle('payouts');

/** Hakediş ödemeleri (`listOrgPayouts`; WEB-012). Kulüp izler; oluşturma/onay/ödeme finans ekibinde (dört göz). */
export default async function Page({ params }: OrgRouteParams) {
  const ctx = await openOrgPage(params, 'club');
  return guardOrgPage(async () => {
    const [t, page] = await Promise.all([
      getTranslations('payouts'),
      fetchMine<listOrgPayoutsResponse>(getListOrgPayoutsUrl(ctx.orgId, { limit: ORG_PAGE_SIZE })),
    ]);
    return (
      <main id="main">
        <h1>{t('title')}</h1>
        <p>{t('intro')}</p>
        <p>
          <Link href={ctx.paths.payments}>{t('paymentsLink')}</Link>
        </p>
        <PayoutListView
          orgId={ctx.orgId}
          kind={ctx.kind}
          first={{ items: page.items.map(toPayoutView), next_cursor: page.next_cursor }}
        />
      </main>
    );
  });
}
