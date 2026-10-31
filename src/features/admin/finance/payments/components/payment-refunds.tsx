'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';

import { buttonVariants } from '@/components/ui/button';
import { CardList, CardListItem } from '@/components/ui/card-list';
import type { ReauthKind } from '@/features/security/reauth';
import { useRouter } from '@/i18n/navigation';

import { ToggleSection } from '../../../components/toggle-section';
import { canHint } from '../../../roles';
import { CreateRefundForm } from '../../refunds/components/create-refund-form';
import { RefundCard } from '../../refunds/components/refund-card';
import type { RefundView } from '../../view';

/**
 * Ödemeden çekilen iadeler ve yeni iade talebi (WEB-017; `adminGetPayment.refunds`, `adminCreateRefund`). Kalem
 * seçenekleri ödemenin bölüşüm satırlarıdır (Go'nun); kalemsiz talep fazla ödeme ya da ödenmeden iptal edilen
 * siparişin parası içindir. Hedef IBAN'lar maskeli gelir.
 */
export function PaymentRefunds({
  paymentId,
  currency,
  lines,
  refunds,
  me,
  roles,
  reauth,
}: {
  paymentId: string;
  currency: string;
  lines: readonly string[];
  refunds: readonly RefundView[];
  me: string;
  roles: readonly string[];
  reauth: ReauthKind;
}) {
  const t = useTranslations('admin.finance.payments');
  const tRefunds = useTranslations('admin.finance.refunds');
  const router = useRouter();
  const [notice, setNotice] = useState<string>();
  return (
    <section aria-labelledby="payment-refunds-title">
      <h2 id="payment-refunds-title">{t('refundsTitle')}</h2>
      <p role="status" className="text-sm font-medium text-success">
        {notice}
      </p>
      {refunds.length === 0 ? <p>{t('noRefunds')}</p> : null}
      <CardList>
        {refunds.map((r) => (
          <CardListItem key={r.refund_id}>
            <RefundCard
              refund={r}
              me={me}
              roles={roles}
              reauth={reauth}
              onDone={(step) => {
                setNotice(tRefunds(`results.${step}`));
                router.refresh();
              }}
            />
          </CardListItem>
        ))}
      </CardList>
      {canHint(roles, 'refundCreate') ? (
        <ToggleSection label={t('createRefund')}>
          {(close) => (
            <div role="group" aria-label={t('createRefund')}>
              <CreateRefundForm
                id={`payment-${paymentId}-refund`}
                payments={[{ payment_id: paymentId }]}
                currency={currency}
                lines={lines}
                onDone={() => {
                  setNotice(tRefunds('due.opened'));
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
    </section>
  );
}
