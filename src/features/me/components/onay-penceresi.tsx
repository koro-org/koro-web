'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';

import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { type ButtonVariants, buttonVariants } from '@/components/ui/button';
import { FieldError } from '@/components/ui/field';
import { toast } from '@/components/ui/toast';
import { useRouter } from '@/i18n/navigation';
import { useApiAction } from '@/lib/actions/use-api-action';
import { useKeyTranslator } from '@/lib/forms/use-api-form';

import { type MeAction, runMeAction } from '../actions';

export type OnayMetinleri = {
  /** Pencereyi açan düğmenin metni ("Üyelikten ayrıl"). */
  trigger: string;
  /** Somut soru ("Üyelikten ayrılmak istiyor musun?"). */
  title: string;
  /** Ne olacağını söyleyen tek cümle. */
  description: string;
  /** Onaylayan düğme ("Üyelikten ayrıl"). */
  confirm: string;
  /** Başarı bildirimi ("Üyelikten ayrıldın."). */
  done: string;
};

/**
 * Onay penceresi (koro-design `koro-onay-pencere`, `alertdialog`; WEB-111): "Vazgeç" önce ve ilk odakta, yıkıcı eylem
 * sonra. İstek sürerken pencere açık kalır; hata pencerede `role="alert"` ile (alt satır), başarıda kapanır, bilgi
 * bildirimi (`toast`) çıkar ve sayfa sunucuda yeniden çizilir (`router.refresh()`). 429/MFA/koşul kapısı
 * `useApiAction`'ın ortak kuralıyla.
 */
export function OnayPenceresi<T>({
  run,
  labels,
  onDone,
  appearance = { variant: 'secondary', size: 'sm' },
  refresh = true,
}: {
  run: () => Promise<T>;
  labels: OnayMetinleri;
  onDone?: (value: T) => void;
  appearance?: ButtonVariants;
  /** Başarıda sayfa yeniden çizilsin mi (varsayılan evet). */
  refresh?: boolean;
}) {
  const t = useTranslations('appShell.actions');
  const tm = useTranslations('me.confirm');
  const { tk } = useKeyTranslator();
  const router = useRouter();
  const action = useApiAction();
  const [open, setOpen] = useState(false);
  const fire = async () => {
    const result = await action.run(run);
    if (!result.ok) return;
    setOpen(false);
    toast.info(labels.done);
    onDone?.(result.value);
    if (refresh) router.refresh();
  };
  return (
    <AlertDialog open={open} onOpenChange={(next) => !action.pending && setOpen(next)}>
      <AlertDialogTrigger className={buttonVariants(appearance)}>
        {labels.trigger}
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{labels.title}</AlertDialogTitle>
          <AlertDialogDescription>{labels.description}</AlertDialogDescription>
        </AlertDialogHeader>
        {action.errorKey ? <FieldError role="alert">{tk(action.errorKey)}</FieldError> : null}
        <AlertDialogFooter>
          <AlertDialogCancel>{tm('cancel')}</AlertDialogCancel>
          <button
            type="button"
            className={buttonVariants({ variant: 'destructive' })}
            aria-disabled={action.blocked || undefined}
            onClick={() => void fire()}
          >
            {action.pending ? t('working') : labels.confirm}
          </button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

/** Sunucu listesinin satırında onaylı `MeAction` (serileştirilebilir tanım; üyelikten ayrıl, başvuruyu geri çek). */
export function MeOnayDugmesi({
  action,
  labels,
  appearance,
}: {
  action: MeAction;
  labels: OnayMetinleri;
  appearance?: ButtonVariants;
}) {
  return <OnayPenceresi run={() => runMeAction(action)} labels={labels} appearance={appearance} />;
}
