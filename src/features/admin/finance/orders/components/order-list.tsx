'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { z } from 'zod';

import { ApiForm } from '@/components/forms/api-form';
import { SubmitButton, TextField } from '@/components/forms/fields';
import { useStepUpGuard } from '@/components/forms/step-up';
import { LoadMore } from '@/components/load-more';
import { Badge, statusBadgeVariant } from '@/components/ui/badge';
import { SectionCard } from '@/components/ui/card';
import { CardList, CardListItem } from '@/components/ui/card-list';
import { EmptyState } from '@/components/ui/empty-state';
import { Link } from '@/i18n/navigation';
import { adminListOrders } from '@/lib/api/generated/endpoints/orders/orders';
import type {
  AdminListOrdersParams,
  OrderCardDTO,
  OrderListOutputBody,
} from '@/lib/api/generated/model';
import { AdminListOrdersQueryParams } from '@/lib/api/generated/zod/orders/orders.zod';
import { type CursorPage, useCursorPages } from '@/lib/api/cursor-pages';
import { okData } from '@/lib/api/http';
import { useApiForm } from '@/lib/forms/use-api-form';
import { formatMoney } from '@/lib/money';
import { ADMIN_PATHS } from '@/lib/routes';

import { DateTime } from '../../../components/date-time';
import { ADMIN_PAGE_SIZE } from '../../../list';

/**
 * Siparişler (`adminListOrders`, en yeni önce; 03 §5.15 `orders.order.list_admin` destek + pad + fin; WEB-017): alıcı
 * unvanı, durum, Go'nun ödenecek/ödenen tutarı, model. Ayrıntı, ödemeler, iadeler ve itiraz çözümü sipariş sayfasında.
 */
export function OrderListView({
  params,
  first,
}: {
  params: AdminListOrdersParams;
  first: CursorPage<OrderCardDTO>;
}) {
  const t = useTranslations('admin.finance.orders');
  const statusLabel = useTranslations('purchases.orderStatuses');
  const unknown = useTranslations('admin.common');
  const pages = useCursorPages<OrderCardDTO>(first, (cursor) =>
    adminListOrders({ ...params, limit: ADMIN_PAGE_SIZE, cursor }),
  );
  if (pages.items.length === 0) {
    if (params.order_no) return <EmptyState title={t('missingReference')} />;
    const status = params.status?.[0];
    const filtered = Boolean(status || params.org_id);
    return (
      <EmptyState
        title={
          status
            ? t(params.org_id ? 'emptyCompanyStatus' : 'emptyStatus', {
                status: statusLabel(status),
              })
            : t(params.org_id ? 'emptyCompany' : 'empty')
        }
        action={filtered ? <Link href={ADMIN_PATHS.finance.orders}>{t('clear')}</Link> : undefined}
      />
    );
  }
  return (
    <>
      <CardList>
        {pages.items.map((o) => (
          <CardListItem key={o.order_id}>
            <p>
              <Link href={ADMIN_PATHS.finance.order(o.order_id)}>{o.order_no}</Link>
              {' · '}
              {o.buyer_title}
              {' · '}
              <Badge variant={statusBadgeVariant(o.status)}>
                {statusLabel.has(o.status) ? statusLabel(o.status) : unknown('unknownStatus')}
              </Badge>
            </p>
            <p>
              {t('amounts', {
                payable: formatMoney(o.payable_amount, o.currency),
                paid: formatMoney(o.paid_amount, o.currency),
              })}
              {' · '}
              {t('model', { code: o.model_code })}
              {' · '}
              <DateTime iso={o.placed_at} />
            </p>
          </CardListItem>
        ))}
      </CardList>
      <LoadMore pages={pages} />
    </>
  );
}

/**
 * Siparişi referans koduyla bulma (müşteri havale açıklamasındaki kodu söyler; boşluk/tire önemsiz). Kod kişisel veri
 * değildir ama tek alıcıyı işaret eder: arama yalnız bileşen belleğinde, yalnız düğmeyle.
 */
const Q = AdminListOrdersQueryParams.shape;
const lookupSchema = z.object({ order_no: Q.order_no.unwrap().trim().min(1) });

type Lookup = { orderNo: string; first: OrderListOutputBody; generation: number };

export function OrderLookup() {
  const t = useTranslations('admin.finance.orders.lookup');
  const guard = useStepUpGuard();
  const [lookup, setLookup] = useState<Lookup>();
  const form = useApiForm(lookupSchema, { order_no: '' });
  return (
    <>
      <SectionCard aria-labelledby="order-lookup-title">
        <h2 id="order-lookup-title">{t('title')}</h2>
        <ApiForm
          id="order-lookup"
          form={form}
          labels={{ order_no: t('orderNo') }}
          submit={({ order_no }) =>
            guard(async () => ({
              orderNo: order_no,
              first: okData(await adminListOrders({ order_no, limit: ADMIN_PAGE_SIZE })),
            }))
          }
          onSuccess={(result) =>
            setLookup((l) => ({ ...result, generation: (l?.generation ?? 0) + 1 }))
          }
        >
          <TextField
            name="order_no"
            autoComplete="off"
            spellCheck={false}
            autoCapitalize="off"
            required
          />
          <SubmitButton>{t('submit')}</SubmitButton>
        </ApiForm>
      </SectionCard>
      {lookup ? (
        <SectionCard aria-labelledby="order-lookup-results" aria-live="polite">
          <h2 id="order-lookup-results">{t('results')}</h2>
          <OrderListView
            key={lookup.generation}
            params={{ order_no: lookup.orderNo }}
            first={lookup.first}
          />
        </SectionCard>
      ) : null}
    </>
  );
}
