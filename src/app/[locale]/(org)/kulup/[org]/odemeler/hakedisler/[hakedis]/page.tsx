import { getTranslations } from 'next-intl/server';
import { notFound } from 'next/navigation';

import { fetchMine } from '@/features/me/server/fetch';
import { orgTitle } from '@/features/org/metadata';
import { openOrgPage, type OrgRouteParams } from '@/features/org/server/context';
import { guardOrgPage } from '@/features/org/server/guard';
import { PayoutDetails } from '@/features/payouts/components/payout-details';
import { toPayoutView } from '@/features/payouts/view';
import {
  getGetOrgPayoutUrl,
  type getOrgPayoutResponse,
} from '@/lib/api/generated/endpoints/ledger/ledger';
import { isUuid } from '@/lib/ids';

export const generateMetadata = orgTitle('payout');

/** Hakediş ödemesi ayrıntısı (`getOrgPayout`; WEB-012). Dekont adresi sayfaya girmez; yalnız tıklanınca alınır. */
export default async function Page({ params }: OrgRouteParams<{ hakedis: string }>) {
  const ctx = await openOrgPage(params, 'club');
  const { hakedis } = await params;
  if (!isUuid(hakedis)) notFound();
  return guardOrgPage(async () => {
    const [t, dto] = await Promise.all([
      getTranslations('payouts'),
      fetchMine<getOrgPayoutResponse>(getGetOrgPayoutUrl(ctx.orgId, hakedis), { missing: [404] }),
    ]);
    if (!dto || dto.org_id !== ctx.orgId) notFound();
    return (
      <main id="main">
        <h1>{t('detailTitle')}</h1>
        <PayoutDetails orgId={ctx.orgId} payout={toPayoutView(dto)} saleHref={ctx.paths.sale} />
      </main>
    );
  });
}
