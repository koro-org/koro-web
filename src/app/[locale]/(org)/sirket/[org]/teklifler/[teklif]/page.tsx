import { getTranslations } from 'next-intl/server';
import { notFound } from 'next/navigation';

import { DurumCipi, PanelSayfa } from '@/components/koro/panel/panel-p2';
import { yanKartliClassName } from '@/components/koro/panel/sayfa';
import { companyAdminHint } from '@/features/company/roles';
import { fetchMine } from '@/features/me/server/fetch';
import { OfferingPurchase, OfferingSummary } from '@/features/purchases/components/offering-page';
import { orgTitle } from '@/features/org/metadata';
import { openOrgPage, type OrgRouteParams } from '@/features/org/server/context';
import { guardOrgPage } from '@/features/org/server/guard';
import {
  getGetOfferingUrl,
  type getOfferingResponse,
} from '@/lib/api/generated/endpoints/catalog/catalog';
import { isUuid } from '@/lib/ids';

export const generateMetadata = orgTitle('offering');

/**
 * Paket ayrıntısı (WEB-013 `getOffering` → WEB-114 koro-design `paket.html`): başlıkta paket adı + kategori çipi;
 * solda "Ne alınıyor", "Açıklama", "Etkinlik ve kulüp"; sağda fiyat kartı ve sepete ekleme (WEB-023, yalnız yönetici
 * ipucunda; recruiter'a "Satın alma yöneticilere açık."). Satış kapalıysa (tükendi, satış bitti, kayıt incelemede)
 * düğme kapalı + neden. Sipariş sepet sayfasında tek `createOrder` ile verilir.
 */
export default async function Page({ params }: OrgRouteParams<{ teklif: string }>) {
  const ctx = await openOrgPage(params, 'company');
  const { teklif } = await params;
  if (!isUuid(teklif)) notFound();
  return guardOrgPage(async () => {
    const [t, tCat, offering] = await Promise.all([
      getTranslations('purchases.offering'),
      getTranslations('purchases.categories'),
      fetchMine<getOfferingResponse>(getGetOfferingUrl(teklif)),
    ]);
    const pending = ctx.org.status === 'pending_review';
    const closedReason =
      offering.status === 'sold_out'
        ? t('closed.soldOut')
        : offering.status !== 'active'
          ? t('closed.ended')
          : pending
            ? t('closed.pending')
            : undefined;
    const category = offering.service.category;
    return (
      <main id="main">
        <PanelSayfa genis>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="m-0 panel-baslik-1">{offering.title}</h1>
            <DurumCipi>
              {tCat.has(category as never) ? tCat(category as never) : category}
            </DurumCipi>
          </div>
          <div className={yanKartliClassName}>
            <OfferingSummary offering={offering} />
            <OfferingPurchase
              offering={offering}
              orgId={ctx.orgId}
              userId={ctx.userId}
              admin={companyAdminHint(ctx.role)}
              {...(closedReason ? { closedReason } : {})}
            />
          </div>
        </PanelSayfa>
      </main>
    );
  });
}
