import { getTranslations } from 'next-intl/server';
import { notFound } from 'next/navigation';

import { companyAdminHint } from '@/features/company/roles';
import { companyTitle } from '@/features/company/metadata';
import { openOrgPage, type OrgRouteParams } from '@/features/org/server/context';
import { guardOrgPage } from '@/features/org/server/guard';
import { OrderDetail } from '@/features/purchases/components/order-detail';
import { loadBuyerOrder } from '@/features/purchases/server/order';
import { Link } from '@/i18n/navigation';
import { isUuid } from '@/lib/ids';

export const generateMetadata = companyTitle('order');

/** Sipariş ayrıntısı (WEB-013; `getOrder`, alıcı görünümü): tutarlar, kalemler, iptal ve teslim onayı/itirazı. */
export default async function Page({ params }: OrgRouteParams<{ siparis: string }>) {
  const ctx = await openOrgPage(params, 'company');
  const { siparis } = await params;
  if (!isUuid(siparis)) notFound();
  return guardOrgPage(async () => {
    const [t, order] = await Promise.all([
      getTranslations('purchases.order'),
      loadBuyerOrder(ctx.orgId, siparis),
    ]);
    return (
      <main id="main">
        <p>
          <Link href={ctx.paths.company.orders}>{t('back')}</Link>
        </p>
        <h1>{t('title', { no: order.order_no })}</h1>
        <OrderDetail order={order} paths={ctx.paths.company} admin={companyAdminHint(ctx.role)} />
      </main>
    );
  });
}
