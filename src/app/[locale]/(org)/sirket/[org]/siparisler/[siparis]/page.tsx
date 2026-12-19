import { getTranslations } from 'next-intl/server';
import { notFound } from 'next/navigation';
import type { ReactNode } from 'react';

import { BosDurum } from '@/components/koro/bos-durum';
import { bolumHatasiMi, istekKimligi } from '@/components/koro/panel/hata';
import { PanelHata } from '@/components/koro/panel/panel-hata';
import { PanelBaslik, PanelSayfa, YalinKart } from '@/components/koro/panel/panel-p2';
import { buttonVariants } from '@/components/ui/button';
import { companyTitle } from '@/features/company/metadata';
import { companyAdminHint } from '@/features/company/roles';
import { openOrgPage, type OrgRouteParams } from '@/features/org/server/context';
import { guardOrgPage } from '@/features/org/server/guard';
import { OrderDetail, OrderStatusChip } from '@/features/purchases/components/order-detail';
import { findBuyerOrder } from '@/features/purchases/server/order';
import { Link } from '@/i18n/navigation';
import { isUuid } from '@/lib/ids';

export const generateMetadata = companyTitle('order');

/**
 * Sipariş ayrıntısı (WEB-013, WEB-113 prototip P2 `siparis.html`; `getOrder`, alıcı görünümü): çizelge, sıradaki adım
 * (havale talimatı sayfası, iptal, teslim onayı/itirazı), kalemler, özet. Satın alma ekranı: işe alım rolüne (`recruiter`)
 * "yalnız şirket yöneticileri" ekranı (04 §2.3; ipucu, Go yine denetler). Bulunamayan sipariş (Go 404 ya da bu
 * şirketin alıcı görünümü değil) "Sipariş bulunamadı."; bölüm hatası yerinde "Yüklenemedi.".
 */
export default async function Page({ params }: OrgRouteParams<{ siparis: string }>) {
  const ctx = await openOrgPage(params, 'company');
  const { siparis } = await params;
  if (!isUuid(siparis)) notFound();
  return guardOrgPage(async () => {
    const t = await getTranslations('purchases.order');
    const p = ctx.paths.company;
    const sayfa = (icerik: ReactNode, baslik: ReactNode = t('pageTitle')) => (
      <main id="main">
        <PanelSayfa genis>
          <PanelBaslik>{baslik}</PanelBaslik>
          {icerik}
        </PanelSayfa>
      </main>
    );
    if (!companyAdminHint(ctx.role)) {
      return sayfa(
        <YalinKart>
          <BosDurum
            kind="start"
            title={t('adminOnly')}
            description={t('adminOnlyNote')}
            action={
              <Link href={ctx.paths.home} className={buttonVariants()}>
                {t('toHome')}
              </Link>
            }
          />
        </YalinKart>,
      );
    }
    let order;
    try {
      order = await findBuyerOrder(ctx.orgId, siparis);
    } catch (error) {
      if (!bolumHatasiMi(error)) throw error;
      return sayfa(
        <YalinKart>
          <PanelHata istekKimligi={istekKimligi(error)} />
        </YalinKart>,
      );
    }
    if (!order) {
      return sayfa(
        <YalinKart>
          <BosDurum
            kind="no-results"
            title={t('notFound')}
            description={t('notFoundNote')}
            action={
              <Link href={p.orders} className={buttonVariants()}>
                {t('back')}
              </Link>
            }
          />
        </YalinKart>,
      );
    }
    return sayfa(
      <OrderDetail
        order={order}
        admin
        suspended={ctx.org.status === 'suspended'}
        paymentHref={p.orderPayment(order.order_id)}
        refundHref={p.orderRefund(order.order_id)}
        offeringsHref={ctx.paths.offerings}
      />,
      <>
        {t('title', { no: order.order_no })} <OrderStatusChip status={order.status} />
      </>,
    );
  });
}
