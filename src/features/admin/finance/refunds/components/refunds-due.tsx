'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';

import { buttonVariants } from '@/components/ui/button';
import { CardList, CardListItem } from '@/components/ui/card-list';
import { DescriptionList } from '@/components/ui/description-list';
import { EmptyState } from '@/components/ui/empty-state';
import { Link, useRouter } from '@/i18n/navigation';
import type { RefundDueDTO } from '@/lib/api/generated/model';
import { formatMoney } from '@/lib/money';
import { ADMIN_PATHS } from '@/lib/routes';

import { DateTime } from '../../../components/date-time';
import { ToggleSection } from '../../../components/toggle-section';
import { CreateRefundForm } from './create-refund-form';

/**
 * İade bekleyen para (`adminListRefundsDue`, en eski önce; 03 §5.16; WEB-017): ödenmiş siparişin iptal edilen kalemi
 * (teklif iptali, iadeyle sonuçlanan itiraz) ya da parası ödenmiş iptal/süresi dolmuş sipariş; açık iadelerin
 * karşıladığı kısım Go'da düşülmüştür. Satırdan iade talebi açılır (tutar Go'nun kalan tutarıyla başlar, kaynak ödeme
 * Go'nun önerdiği ödemelerden seçilir). Talep dört göze girer. Para birimi satırın kendisinden (`currency`, BE-129).
 */
const F = ADMIN_PATHS.finance;

export function RefundsDue({
  items,
  canCreate,
}: {
  items: readonly RefundDueDTO[];
  canCreate: boolean;
}) {
  const t = useTranslations('admin.finance.refunds.due');
  const router = useRouter();
  const [notice, setNotice] = useState<string>();
  return (
    <>
      <p role="status" className="text-sm font-medium text-success">
        {notice}
      </p>
      {items.length === 0 ? <EmptyState title={t('empty')} /> : null}
      <CardList>
        {items.map((d) => {
          const key = `${d.order_id}-${d.order_line_id ?? 'order'}`;
          return (
            <CardListItem key={key}>
              <article aria-labelledby={`due-${key}`}>
                <h3 id={`due-${key}`}>
                  {formatMoney(d.amount, d.currency)} ·{' '}
                  <Link href={F.order(d.order_id)}>{t('order', { orderNo: d.order_no })}</Link>
                </h3>
                <DescriptionList>
                  <dt>{t('scope')}</dt>
                  <dd>{d.order_line_id ? t('line', { id: d.order_line_id }) : t('wholeOrder')}</dd>
                  <dt>{t('since')}</dt>
                  <dd>
                    <DateTime iso={d.since} />
                  </dd>
                  <dt>{t('payments')}</dt>
                  <dd>
                    <CardList>
                      {d.payments.map((p) => (
                        <CardListItem key={p.payment_id}>
                          <Link href={F.payment(p.payment_id)}>
                            {t('payment', {
                              id: p.payment_id.slice(0, 8),
                              amount: formatMoney(p.available_amount, d.currency),
                            })}
                          </Link>
                        </CardListItem>
                      ))}
                    </CardList>
                  </dd>
                </DescriptionList>
                {canCreate && d.payments.length > 0 ? (
                  <ToggleSection label={t('open')}>
                    {(close) => (
                      <div role="group" aria-label={t('open')}>
                        <CreateRefundForm
                          id={`due-${key}-create`}
                          payments={d.payments}
                          currency={d.currency}
                          fixedLineId={d.order_line_id}
                          amount={d.amount}
                          onDone={() => {
                            setNotice(t('opened'));
                            close();
                            router.refresh();
                          }}
                        />
                        <button
                          type="button"
                          onClick={close}
                          className={buttonVariants({ variant: 'outline' })}
                        >
                          {t('cancel')}
                        </button>
                      </div>
                    )}
                  </ToggleSection>
                ) : null}
              </article>
            </CardListItem>
          );
        })}
      </CardList>
    </>
  );
}
