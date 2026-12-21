import { getFormatter, getNow, getTranslations } from 'next-intl/server';
import { notFound } from 'next/navigation';

import { DurumCipi, PanelBaslik, PanelSayfa } from '@/components/koro/panel/panel-p2';
import { yanKartliClassName } from '@/components/koro/panel/sayfa';
import { companyAdminHint } from '@/features/company/roles';
import { fetchMine } from '@/features/me/server/fetch';
import { OfferingPurchase, OfferingSummary } from '@/features/purchases/components/offering-page';
import { MOMENT_FORMAT, salesPhase } from '@/features/purchases/moments';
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
 * ipucunda; recruiter'a "Satın alma yöneticilere açık."). Satış kapalıysa (tükendi, satış bitti, satış henüz açılmadı
 * (açılış anıyla; WEB-179 E12), kayıt incelemede) düğme kapalı + neden. Açılışın denetimi yine Go'da (sepete ekleme).
 * Sipariş sepet sayfasında tek `createOrder` ile verilir.
 */
export default async function Page({ params }: OrgRouteParams<{ teklif: string }>) {
  const ctx = await openOrgPage(params, 'company');
  const { teklif } = await params;
  if (!isUuid(teklif)) notFound();
  return guardOrgPage(async () => {
    const [t, tCat, format, now, offering] = await Promise.all([
      getTranslations('purchases.offering'),
      getTranslations('purchases.categories'),
      getFormatter(),
      getNow(),
      fetchMine<getOfferingResponse>(getGetOfferingUrl(teklif)),
    ]);
    const pending = ctx.org.status === 'pending_review';
    const phase = salesPhase(offering, now.getTime());
    const closedReason =
      offering.status === 'sold_out'
        ? t('closed.soldOut')
        : offering.status !== 'active' || phase === 'after'
          ? t('closed.ended')
          : phase === 'before' && offering.sales_start_at
            ? t('closed.notOpen', {
                date: format.dateTime(new Date(offering.sales_start_at), MOMENT_FORMAT),
              })
            : pending
              ? t('closed.pending')
              : undefined;
    const category = offering.service.category;
    return (
      <main id="main">
        <PanelSayfa genis>
          <PanelBaslik
            yardim={
              <DurumCipi className="ml-2">
                {tCat.has(category as never) ? tCat(category as never) : category}
              </DurumCipi>
            }
          >
            {offering.title}
          </PanelBaslik>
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
