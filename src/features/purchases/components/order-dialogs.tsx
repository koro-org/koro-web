'use client';

import { useTranslations } from 'next-intl';
import { useId, useState } from 'react';
import type { ZodType } from 'zod';

import { buttonVariants } from '@/components/ui/button';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { fieldClasses } from '@/components/ui/field';
import { toast } from '@/components/ui/toast';
import { useRouter } from '@/i18n/navigation';
import { useApiAction } from '@/lib/actions/use-api-action';
import {
  cancelOrder,
  confirmOrderLine,
  disputeOrderLine,
} from '@/lib/api/generated/endpoints/orders/orders';
import { CancelOrderBody, DisputeOrderLineBody } from '@/lib/api/generated/zod/orders/orders.zod';
import { okData } from '@/lib/api/http';
import { useKeyTranslator } from '@/lib/forms/use-api-form';
import { useIdempotencyKeeper } from '@/lib/idempotency';
import { cn } from '@/lib/utils';

/**
 * Sipariş ayrıntısının onay pencereleri (WEB-113; prototip `siparis.html` `#…-onay-l-*`, `#…-itiraz-l-*`,
 * `#odeme-iptal`): teslimi onayla (geri alınmaz; itiraz hakkı kapanır), itiraz et (gerekçe), siparişi iptal et
 * (gerekçe; yalnız ödeme bekleyen). İlk odak "Vazgeç"te, Vazgeç birincilden önce, Esc kapatır, odak açan düğmeye döner
 * (Radix). Gerekçe sözleşmenin Zod şemasıyla denetlenir; Go hatası pencerede `role="alert"`. Başarıda toast + sayfa
 * yenilenir. Eylemler yalnız yönetici ipucunda çizilir; karar Go'nun.
 */
function DecisionDialog({
  trigger,
  triggerVariant = 'default',
  title,
  body,
  cancelLabel,
  submitLabel,
  submitVariant = 'default',
  reason,
  run,
  done,
}: {
  trigger: string;
  triggerVariant?: 'default' | 'secondary';
  title: string;
  body: string;
  cancelLabel: string;
  submitLabel: string;
  submitVariant?: 'default' | 'destructive';
  /** Gerekçe alanı (etiket + sözleşme şeması); yoksa salt onay penceresi. */
  reason?: { label: string; schema: ZodType<string> };
  run: (reason: string) => Promise<unknown>;
  done: string;
}) {
  const { tk } = useKeyTranslator();
  const tForms = useTranslations('forms.errors');
  const router = useRouter();
  const action = useApiAction();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [invalid, setInvalid] = useState(false);
  const fieldId = useId();
  const submit = async () => {
    const value = text.trim();
    if (reason && !reason.schema.safeParse(value).success) {
      setInvalid(true);
      document.getElementById(fieldId)?.focus();
      return;
    }
    const result = await action.run(() => run(value));
    if (!result.ok) return;
    setOpen(false);
    setText('');
    toast.success(done);
    router.refresh();
  };
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) setInvalid(false);
      }}
    >
      <DialogTrigger className={buttonVariants({ variant: triggerVariant })}>
        {trigger}
      </DialogTrigger>
      <DialogContent role={reason ? 'dialog' : 'alertdialog'} showCloseButton={false}>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{body}</DialogDescription>
        </DialogHeader>
        {reason ? (
          <div className={fieldClasses.root}>
            <label htmlFor={fieldId} className={fieldClasses.label}>
              {reason.label}
            </label>
            <textarea
              id={fieldId}
              rows={3}
              value={text}
              onChange={(event) => {
                setText(event.target.value);
                setInvalid(false);
              }}
              aria-invalid={invalid || undefined}
              aria-describedby={invalid ? `${fieldId}-hata` : undefined}
              className={cn(fieldClasses.control, fieldClasses.textarea)}
            />
            {invalid ? (
              <p id={`${fieldId}-hata`} className={cn(fieldClasses.error, 'm-0')}>
                {tForms('required')}
              </p>
            ) : null}
          </div>
        ) : null}
        {action.errorKey ? (
          <p role="alert" className="m-0 text-sm font-medium text-destructive">
            {tk(action.errorKey)}
          </p>
        ) : null}
        <DialogFooter>
          <DialogClose autoFocus className={buttonVariants({ variant: 'secondary' })}>
            {cancelLabel}
          </DialogClose>
          <button
            type="button"
            className={buttonVariants({ variant: submitVariant })}
            aria-disabled={action.blocked || undefined}
            onClick={() => void submit()}
          >
            {submitLabel}
          </button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function ConfirmLineDialog({ lineId, title }: { lineId: string; title: string }) {
  const t = useTranslations('purchases.order.dialogs');
  return (
    <DecisionDialog
      trigger={t('confirm')}
      title={t('confirmTitle')}
      body={t('confirmBody', { title })}
      cancelLabel={t('back')}
      submitLabel={t('confirm')}
      run={async () => okData(await confirmOrderLine(lineId))}
      done={t('confirmed')}
    />
  );
}

export function DisputeLineDialog({ lineId, title }: { lineId: string; title: string }) {
  const t = useTranslations('purchases.order.dialogs');
  return (
    <DecisionDialog
      trigger={t('dispute')}
      triggerVariant="secondary"
      title={t('disputeTitle')}
      body={t('disputeBody', { title })}
      cancelLabel={t('back')}
      submitLabel={t('dispute')}
      submitVariant="destructive"
      reason={{ label: t('disputeReason'), schema: DisputeOrderLineBody.shape.dispute_reason }}
      run={async (dispute_reason) => okData(await disputeOrderLine(lineId, { dispute_reason }))}
      done={t('disputed')}
    />
  );
}

export function CancelOrderDialog({ orderId }: { orderId: string }) {
  const t = useTranslations('purchases.order.dialogs');
  const idempotency = useIdempotencyKeeper();
  return (
    <DecisionDialog
      trigger={t('cancel')}
      triggerVariant="secondary"
      title={t('cancelTitle')}
      body={t('cancelBody')}
      cancelLabel={t('cancelKeep')}
      submitLabel={t('cancel')}
      submitVariant="destructive"
      reason={{ label: t('cancelReason'), schema: CancelOrderBody.shape.reason }}
      run={async (reason) =>
        okData(await cancelOrder(orderId, { reason }, { headers: idempotency.headers({ reason }) }))
      }
      done={t('cancelled')}
    />
  );
}
