'use client';

import { useFormatter, useTranslations } from 'next-intl';

import { ToggleSection } from '@/components/actions/toggle-section';
import { CardList, CardListItem } from '@/components/ui/card-list';
import { DescriptionList } from '@/components/ui/description-list';
import { Link } from '@/i18n/navigation';
import { formatMoney } from '@/lib/money';
import { orgPanelPaths } from '@/lib/routes';

import { canAskRefund, type RefundOptionView } from '../model';
import { RefundRequestForm } from './refund-request-form';

/**
 * Siparişin kalem seçenekleri (`listOrderRefundRequests.lines`; WEB-024): kalem başına Go'nun talep edilebilir tutarı
 * (`refundable_amount`, kuruş), talep için son tarih (`request_deadline`: teslim + talep penceresi; teslim edilmemiş
 * kalemde yok) ve talep açılamıyorsa nedeni (`blocked_reason`). İstemci tutar, süre ya da uygunluk hesaplamaz; form yalnız
 * Go'nun `eligible` dediği kalemde ve şirket yöneticisi ipucunda (`admin`, Q-29: işe alım yalnız görür) açılır. Karar
 * bekleyen talebin ayrıntısına bağlantı verilir.
 */
export function RefundOptions({
  orgId,
  orderId,
  currency,
  lines,
  admin,
}: {
  orgId: string;
  orderId: string;
  currency: string;
  lines: readonly RefundOptionView[];
  admin: boolean;
}) {
  const t = useTranslations('refundRequests.order');
  const tBlocked = useTranslations('refundRequests.blocked');
  const format = useFormatter();
  const paths = orgPanelPaths('company', orgId).company;
  if (lines.length === 0) return <p>{t('noLines')}</p>;
  return (
    <CardList>
      {lines.map((line) => {
        const titleId = `refund-line-${line.order_line_id}`;
        const open = canAskRefund(line);
        return (
          <CardListItem key={line.order_line_id}>
            <article aria-labelledby={titleId}>
              <h3 id={titleId}>{line.title}</h3>
              <DescriptionList>
                <dt>{t('refundable')}</dt>
                <dd>{formatMoney(line.refundable_amount, currency)}</dd>
                {line.request_deadline ? (
                  <>
                    <dt>{t('deadline')}</dt>
                    <dd>
                      <time dateTime={line.request_deadline}>
                        {format.dateTime(new Date(line.request_deadline), {
                          dateStyle: 'long',
                          timeStyle: 'short',
                        })}
                      </time>
                    </dd>
                  </>
                ) : null}
              </DescriptionList>
              {open && !line.request_deadline ? <p>{t('noDeadline')}</p> : null}
              {line.blocked_reason ? <p>{tBlocked(line.blocked_reason)}</p> : null}
              {line.open_refund_request_id ? (
                <p>
                  <Link href={paths.refundRequest(line.open_refund_request_id)}>
                    {t('openRequest')}
                  </Link>
                </p>
              ) : null}
              {open && admin ? (
                <ToggleSection label={t('ask')}>
                  {(close) => (
                    <div role="group" aria-label={t('askFor', { title: line.title })}>
                      <RefundRequestForm
                        orgId={orgId}
                        orderId={orderId}
                        currency={currency}
                        line={line}
                        onCancel={close}
                      />
                    </div>
                  )}
                </ToggleSection>
              ) : null}
            </article>
          </CardListItem>
        );
      })}
    </CardList>
  );
}
