import { getTranslations } from 'next-intl/server';

import { PanelSayfa } from '@/components/koro/panel/panel-p2';
import { YoneticiyeAcik } from '@/components/koro/panel/sayfa';
import { companyAdminHint } from '@/features/company/roles';
import { fetchMine } from '@/features/me/server/fetch';
import { orgTitle } from '@/features/org/metadata';
import { openOrgPage, type OrgRouteParams } from '@/features/org/server/context';
import { guardOrgPage } from '@/features/org/server/guard';
import { CartCheckout } from '@/features/purchases/components/cart-checkout';
import {
  getListOrgLegalPartiesUrl,
  type listOrgLegalPartiesResponse,
} from '@/lib/api/generated/endpoints/parties/parties';

export const generateMetadata = orgTitle('cart');

/**
 * Sepet ve sipariş (WEB-023; `createOrder`, Q-25/Q-28 → WEB-114 koro-design `sepet.html`). Sepet tarayıcıda (sekme
 * belleği); sayfa yalnız şirketin doğrulanmış alıcı fatura bilgilerini okur (`listOrgLegalParties`, ipucu: Go
 * `orders.buyer_party_required` ile yine denetler). İşe alım rolünde fatura bilgisi okunmaz, sepet yerine "yalnız
 * yöneticilere açık" ekranı (satın alma şirket yöneticisinin).
 */
export default async function Page({ params }: OrgRouteParams) {
  const ctx = await openOrgPage(params, 'company');
  return guardOrgPage(async () => {
    const admin = companyAdminHint(ctx.role);
    const [t, parties] = await Promise.all([
      getTranslations('purchases.cart'),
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
        <PanelSayfa genis>
          {admin ? (
            <CartCheckout orgId={ctx.orgId} userId={ctx.userId} parties={buyerParties} />
          ) : (
            <YoneticiyeAcik page={t('title')} homeHref={ctx.paths.home} />
          )}
        </PanelSayfa>
      </main>
    );
  });
}
