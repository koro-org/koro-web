'use client';

import { DownloadIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { ActionButton } from '@/components/actions/action-button';
import { ReasonAction } from '@/components/actions/reason-action';
import { ActionBar } from '@/components/ui/action-bar';
import { useRouter } from '@/i18n/navigation';
import {
  cancelOrder,
  confirmOrderLine,
  disputeOrderLine,
  getOrderLineEvidence,
} from '@/lib/api/generated/endpoints/orders/orders';
import { CancelOrderBody, DisputeOrderLineBody } from '@/lib/api/generated/zod/orders/orders.zod';
import { okData } from '@/lib/api/http';
import { NO_STORE, openSignedDownload } from '@/lib/download';
import { useIdempotencyKeeper } from '@/lib/idempotency';

/**
 * Siparişin alıcı eylemleri (WEB-013; 03 §5.15): yalnız şirket yöneticisinin (Go denetler; düğmeler ipucu).
 *
 * - `CancelOrderAction`: yalnız ödeme bekleyen sipariş (Go: 409 `orders.invalid_state`); gerekçe zorunlu. Ödenmiş
 *   siparişte iptal yerine kalem başına iade talebi açılır (`features/refund-requests`, WEB-024).
 * - `LineReceiptActions`: satıcı teslim ettiğini işaretlediyse kalem onaylanır ya da itiraz penceresinde itiraz edilir.
 * - `EvidenceDownload`: teslim kanıtı; ≤ 5 dk imzalı adres **yalnız tıklanınca** alınır (önbelleksiz), her indirme
 *   Go'da denetlenir.
 */
export function CancelOrderAction({ orderId }: { orderId: string }) {
  const t = useTranslations('purchases.order');
  const router = useRouter();
  const idempotency = useIdempotencyKeeper();
  return (
    <ReasonAction
      id={`order-cancel-${orderId}`}
      label={t('cancel')}
      field="reason"
      reasonLabel={t('cancelReason')}
      hint={t('cancelHint')}
      schema={CancelOrderBody.shape.reason}
      run={async (reason) =>
        okData(await cancelOrder(orderId, { reason }, { headers: idempotency.headers({ reason }) }))
      }
      onDone={() => {
        idempotency.reset();
        router.refresh();
      }}
    />
  );
}

export function LineReceiptActions({ lineId, title }: { lineId: string; title: string }) {
  const t = useTranslations('purchases.order');
  const router = useRouter();
  return (
    <ActionBar className="my-0">
      <ActionButton
        run={async () => okData(await confirmOrderLine(lineId))}
        confirm={t('confirmLineQuestion', { title })}
        onDone={() => router.refresh()}
      >
        {t('confirmLine')}
      </ActionButton>
      <ReasonAction
        id={`line-dispute-${lineId}`}
        label={t('disputeLine')}
        field="dispute_reason"
        reasonLabel={t('disputeReason')}
        hint={t('disputeHint')}
        schema={DisputeOrderLineBody.shape.dispute_reason}
        run={async (dispute_reason) => okData(await disputeOrderLine(lineId, { dispute_reason }))}
        onDone={() => router.refresh()}
      />
    </ActionBar>
  );
}

export function EvidenceDownload({
  lineId,
  compact = false,
}: {
  lineId: string;
  compact?: boolean;
}) {
  const t = useTranslations('purchases.order');
  return (
    <ActionButton
      run={() => openSignedDownload(() => getOrderLineEvidence(lineId, NO_STORE))}
      {...(compact
        ? {
            appearance: { variant: 'secondary', size: 'sm' } as const,
            icon: <DownloadIcon aria-hidden="true" />,
          }
        : {})}
    >
      {compact ? t('dialogs.download') : t('evidence')}
    </ActionButton>
  );
}
