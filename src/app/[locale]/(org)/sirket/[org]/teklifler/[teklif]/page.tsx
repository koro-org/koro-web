import { getTranslations } from 'next-intl/server';
import { notFound } from 'next/navigation';

import { companyAdminHint } from '@/features/company/roles';
import { orgTitle } from '@/features/org/metadata';
import { fetchMine } from '@/features/me/server/fetch';
import { openOrgPage, type OrgRouteParams } from '@/features/org/server/context';
import { guardOrgPage } from '@/features/org/server/guard';
import { OfferingDetails } from '@/features/offerings/components/offering-details';
import { AddToCart } from '@/features/purchases/components/add-to-cart';
import { Link } from '@/i18n/navigation';
import {
  getGetOfferingUrl,
  type getOfferingResponse,
} from '@/lib/api/generated/endpoints/catalog/catalog';
import { isUuid } from '@/lib/ids';

export const generateMetadata = orgTitle('offering');

/**
 * Teklif (WEB-013; `getOffering`) ve sepete koyma (WEB-023). Sepet formu yalnız satıştaki teklifte ve şirket yöneticisi
 * ipucunda; sipariş sepet sayfasında tek `createOrder` ile verilir (fatura bilgisi orada seçilir).
 */
export default async function Page({ params }: OrgRouteParams<{ teklif: string }>) {
  const ctx = await openOrgPage(params, 'company');
  const { teklif } = await params;
  if (!isUuid(teklif)) notFound();
  return guardOrgPage(async () => {
    const admin = companyAdminHint(ctx.role);
    const [t, offering] = await Promise.all([
      getTranslations('purchases.offering'),
      fetchMine<getOfferingResponse>(getGetOfferingUrl(teklif)),
    ]);
    return (
      <main id="main">
        <p>
          <Link href={ctx.paths.offerings}>{t('back')}</Link>
        </p>
        <h1>{offering.title}</h1>
        <p>{t('seller', { name: offering.seller.name })}</p>
        <OfferingDetails offering={offering} />
        {offering.status === 'active' && admin ? (
          <AddToCart
            orgId={ctx.orgId}
            userId={ctx.userId}
            offeringId={offering.offering_id}
            title={offering.title}
            perBuyerLimit={offering.per_buyer_limit}
          />
        ) : null}
        {offering.status === 'active' && !admin ? <p>{t('adminOnly')}</p> : null}
      </main>
    );
  });
}
