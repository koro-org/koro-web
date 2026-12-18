import 'server-only';

import { getTranslations } from 'next-intl/server';
import { notFound } from 'next/navigation';
import type { ReactNode } from 'react';

import { LinkRow } from '@/components/ui/link-row';
import { fetchMine } from '@/features/me/server/fetch';
import { ORG_PAGE_SIZE } from '@/features/org/list';
import type { OrgContext } from '@/features/org/server/context';
import { Link } from '@/i18n/navigation';
import {
  getGetOrgPayoutUrl,
  getListOrgPayoutsUrl,
  type getOrgPayoutResponse,
  type listOrgPayoutsResponse,
} from '@/lib/api/generated/endpoints/ledger/ledger';
import { isUuid } from '@/lib/ids';

import { PayoutDetails } from '../components/payout-details';
import { PayoutListView } from '../components/payout-list';
import { toPayoutView } from '../view';

/**
 * Satıcı org'un hakediş ödemeleri (WEB-012; kulüp ve üniversite panelleri ortak, WEB-031). Bileşen değil işlevdir:
 * okumalar sayfanın `guardOrgPage`'i içinde beklenir. Org izler; oluşturma/onay/ödeme finans ekibinde (dört göz).
 * Dekont adresi sayfaya girmez (`toPayoutView`); yalnız tıklanınca alınır.
 */

/** Hakediş ödemeleri (`listOrgPayouts`). */
export async function renderSellerPayouts(ctx: OrgContext): Promise<ReactNode> {
  const [t, page] = await Promise.all([
    getTranslations('payouts'),
    fetchMine<listOrgPayoutsResponse>(getListOrgPayoutsUrl(ctx.orgId, { limit: ORG_PAGE_SIZE })),
  ]);
  return (
    <main id="main">
      <h1>{t('title')}</h1>
      <p>{t('intro')}</p>
      <LinkRow>
        <Link href={ctx.paths.payments}>{t('paymentsLink')}</Link>
      </LinkRow>
      <PayoutListView
        orgId={ctx.orgId}
        kind={ctx.kind}
        first={{ items: page.items.map(toPayoutView), next_cursor: page.next_cursor }}
      />
    </main>
  );
}

/** Hakediş ödemesi ayrıntısı (`getOrgPayout`); başka org'un ödemesi bu panelde 404. */
export async function renderSellerPayout(ctx: OrgContext, payoutId: string): Promise<ReactNode> {
  if (!isUuid(payoutId)) notFound();
  const [t, dto] = await Promise.all([
    getTranslations('payouts'),
    fetchMine<getOrgPayoutResponse>(getGetOrgPayoutUrl(ctx.orgId, payoutId), { missing: [404] }),
  ]);
  if (!dto || dto.org_id !== ctx.orgId) notFound();
  return (
    <main id="main">
      <h1>{t('detailTitle')}</h1>
      <PayoutDetails orgId={ctx.orgId} payout={toPayoutView(dto)} saleHref={ctx.paths.sale} />
    </main>
  );
}
