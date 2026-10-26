import { getTranslations } from 'next-intl/server';
import { notFound } from 'next/navigation';

import { companyAdminHint } from '@/features/company/roles';
import { orgTitle } from '@/features/org/metadata';
import { fetchMine } from '@/features/me/server/fetch';
import { openOrgPage, type OrgRouteParams } from '@/features/org/server/context';
import { guardOrgPage } from '@/features/org/server/guard';
import { OfferingDetails } from '@/features/offerings/components/offering-details';
import { PurchaseForm } from '@/features/purchases/components/purchase-form';
import { Link } from '@/i18n/navigation';
import {
  getGetOfferingUrl,
  type getOfferingResponse,
} from '@/lib/api/generated/endpoints/catalog/catalog';
import {
  getListOrgLegalPartiesUrl,
  type listOrgLegalPartiesResponse,
} from '@/lib/api/generated/endpoints/parties/parties';
import { isUuid } from '@/lib/ids';

export const generateMetadata = orgTitle('offering');

/**
 * Teklif ve satın alma (WEB-013; `getOffering` + `createOrder`). Form yalnız satıştaki teklifte ve şirket yöneticisi
 * ipucunda; fatura bilgisi seçenekleri şirketin doğrulanmış alıcı tarafları (`listOrgLegalParties`, ipucu: Go
 * `orders.buyer_party_required` ile yine denetler). İşe alım rolünde fatura bilgisi okunmaz.
 */
export default async function Page({ params }: OrgRouteParams<{ teklif: string }>) {
  const ctx = await openOrgPage(params, 'company');
  const { teklif } = await params;
  if (!isUuid(teklif)) notFound();
  return guardOrgPage(async () => {
    const admin = companyAdminHint(ctx.role);
    const [t, offering, parties] = await Promise.all([
      getTranslations('purchases.offering'),
      fetchMine<getOfferingResponse>(getGetOfferingUrl(teklif)),
      admin
        ? fetchMine<listOrgLegalPartiesResponse>(getListOrgLegalPartiesUrl(ctx.orgId), {
            missing: [403],
          })
        : null,
    ]);
    const buyerParties = (parties?.items ?? [])
      .filter((p) => p.kind === 'buyer_company' && p.status === 'verified')
      .map((p) => ({ partyId: p.party_id, title: p.title }));
    return (
      <main id="main">
        <p>
          <Link href={ctx.paths.offerings}>{t('back')}</Link>
        </p>
        <h1>{offering.title}</h1>
        <p>{t('seller', { name: offering.seller.name })}</p>
        <OfferingDetails offering={offering} />
        {offering.status === 'active' && admin ? (
          <PurchaseForm
            orgId={ctx.orgId}
            offeringId={offering.offering_id}
            parties={buyerParties}
            perBuyerLimit={offering.per_buyer_limit}
          />
        ) : null}
        {offering.status === 'active' && !admin ? <p>{t('adminOnly')}</p> : null}
      </main>
    );
  });
}
