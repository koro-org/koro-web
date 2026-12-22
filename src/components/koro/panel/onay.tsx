'use client';

import { useState, type ReactNode, type RefObject } from 'react';

import { RetryAfterNote } from '@/components/forms/retry-after-note';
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
import { buttonVariants, type ButtonVariants } from '@/components/ui/button';
import { FieldError } from '@/components/ui/field';
import { useApiAction } from '@/lib/actions/use-api-action';
import { useKeyTranslator } from '@/lib/forms/use-api-form';

/**
 * Onay penceresi (koro-design panel `onayDialog` → `AlertDialog`; WEB-114): başlık, kısa metin, "Vazgeç" birincilden
 * önce ve ilk odak (Radix `AlertDialogCancel`), Esc kapatır, odak açan düğmeye döner. Eylem `useApiAction` ile
 * (adım yükseltme, koşul kapısı, 429 bekleme, Go hata metni pencerede); başarıda pencere kapanır, `onDone` çalışır.
 * `tone="hata"` geri alınmaz eylem (kırmızı), `birincil` zararsız onay. Menü öğesinden açılan pencerede `trigger`
 * yerine `opened` verilir: açıklık çağıranda, kapanınca odak `returnFocus`'a (menü düğmesi) döner.
 */
export function OnayPenceresi<T>({
  trigger,
  opened,
  triggerAppearance = { variant: 'secondary', size: 'sm' },
  title,
  body,
  confirm,
  cancel,
  tone = 'hata',
  run,
  onDone,
  children,
}: {
  /** Açan düğmenin metni. */
  trigger?: ReactNode;
  opened?: {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    returnFocus: RefObject<HTMLElement | null>;
  };
  triggerAppearance?: ButtonVariants;
  title: ReactNode;
  body: ReactNode;
  confirm: string;
  cancel: string;
  tone?: 'hata' | 'birincil';
  run: () => Promise<T>;
  onDone?: (value: T) => void | Promise<void>;
  /** Pencere gövdesindeki ek içerik (ör. onay kutusu). */
  children?: ReactNode;
}) {
  const own = useState(false);
  const [open, setOpen] = opened ? [opened.open, opened.onOpenChange] : own;
  const action = useApiAction();
  const { tk } = useKeyTranslator();
  const waitId = `onay-bekle-${confirm}`;
  return (
    <AlertDialog open={open} onOpenChange={setOpen}>
      {opened ? null : (
        <AlertDialogTrigger asChild>
          <button type="button" className={buttonVariants(triggerAppearance)}>
            {trigger}
          </button>
        </AlertDialogTrigger>
      )}
      <AlertDialogContent
        data-density="panel"
        {...(opened
          ? {
              onCloseAutoFocus: (event: Event) => {
                event.preventDefault();
                opened.returnFocus.current?.focus();
              },
            }
          : {})}
      >
        <AlertDialogHeader>
          <AlertDialogTitle className="panel-baslik-2">{title}</AlertDialogTitle>
          <AlertDialogDescription className="panel-govde">{body}</AlertDialogDescription>
        </AlertDialogHeader>
        {children}
        {action.errorKey ? <FieldError role="alert">{tk(action.errorKey)}</FieldError> : null}
        <RetryAfterNote id={waitId} left={action.wait} />
        <AlertDialogFooter>
          <AlertDialogCancel className={buttonVariants({ variant: 'secondary', size: 'sm' })}>
            {cancel}
          </AlertDialogCancel>
          <button
            type="button"
            aria-disabled={action.blocked || undefined}
            {...(action.wait > 0 ? { 'aria-describedby': waitId } : {})}
            className={buttonVariants({
              variant: tone === 'hata' ? 'destructive' : 'default',
              size: 'sm',
            })}
            onClick={async () => {
              if (action.blocked) return;
              const result = await action.run(run);
              if (result.ok) {
                setOpen(false);
                await onDone?.(result.value);
              }
            }}
          >
            {confirm}
          </button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
