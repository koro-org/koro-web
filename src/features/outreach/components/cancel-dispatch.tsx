'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { buttonVariants } from '@/components/ui/button';
import { toast } from '@/components/ui/toast';
import { useRouter } from '@/i18n/navigation';
import { useApiAction } from '@/lib/actions/use-api-action';
import { cancelDispatch } from '@/lib/api/generated/endpoints/outreach/outreach';
import { okData } from '@/lib/api/http';
import { useKeyTranslator } from '@/lib/forms/use-api-form';
import { useIdempotencyKeeper } from '@/lib/idempotency';

/**
 * Planlanmış dağıtımı iptal et (`cancelDispatch`; WEB-011, WEB-113 prototip `#iptal-gonderim`). Onay penceresi: ilk
 * odak "Gönderim kalsın", Esc kapatır; iptal edilince toast + sayfa yenilenir. Yalnız `scheduled` iken (koşmaya
 * başlayınca Go 409 `outreach.invalid_state`); şirketin dağıtım hakkı geri döner. Hata pencerede `role="alert"`.
 */
export function CancelDispatch({ orgId, dispatchId }: { orgId: string; dispatchId: string }) {
  const t = useTranslations('outreach.dispatch');
  const { tk } = useKeyTranslator();
  const router = useRouter();
  const idempotency = useIdempotencyKeeper();
  const action = useApiAction();
  const [open, setOpen] = useState(false);
  const cancel = async () => {
    const result = await action.run(async () =>
      okData(
        await cancelDispatch(orgId, dispatchId, {
          headers: idempotency.headers({ cancel: dispatchId }),
        }),
      ),
    );
    if (!result.ok) return;
    setOpen(false);
    toast.success(t('cancelled'));
    router.refresh();
  };
  return (
    <AlertDialog open={open} onOpenChange={setOpen}>
      <AlertDialogTrigger className={buttonVariants({ variant: 'destructive' })}>
        {t('cancel')}
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{t('cancelTitle')}</AlertDialogTitle>
          <AlertDialogDescription>{t('cancelConfirm')}</AlertDialogDescription>
        </AlertDialogHeader>
        {action.errorKey ? (
          <p role="alert" className="m-0 text-sm font-medium text-destructive">
            {tk(action.errorKey)}
          </p>
        ) : null}
        <AlertDialogFooter>
          <AlertDialogCancel autoFocus>{t('cancelKeep')}</AlertDialogCancel>
          <AlertDialogAction
            variant="destructive"
            aria-disabled={action.blocked || undefined}
            onClick={(event) => {
              event.preventDefault();
              void cancel();
            }}
          >
            {t('cancelSubmit')}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
