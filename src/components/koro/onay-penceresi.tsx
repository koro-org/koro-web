'use client';

import type { ReactNode } from 'react';

import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { buttonVariants } from '@/components/ui/button';

/**
 * Onay penceresi (koro-design S1 `koro-onay-pencere`: takibi bırak, kaydı iptal et, bekleme listesinden çık):
 * `alertdialog`, başlık + tek cümle, önce "Vazgeç" (ilk odak), sonra kırmızı birincil eylem. Eylem sürerken düğme
 * meşgul (`aria-disabled`); başarıda çağıran pencereyi kapatır, hata iletisi (`error`) pencerede `role="alert"`.
 */
export function OnayPenceresi({
  open,
  onOpenChange,
  title,
  body,
  cancel,
  confirm,
  onConfirm,
  pending = false,
  error,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: ReactNode;
  body: ReactNode;
  cancel: string;
  confirm: string;
  onConfirm: () => void;
  pending?: boolean;
  error?: ReactNode;
}) {
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{body}</AlertDialogDescription>
        </AlertDialogHeader>
        {error ? (
          <p role="alert" className="m-0 text-sm font-medium text-destructive">
            {error}
          </p>
        ) : null}
        <AlertDialogFooter>
          <AlertDialogCancel>{cancel}</AlertDialogCancel>
          <button
            type="button"
            aria-disabled={pending || undefined}
            onClick={() => {
              if (!pending) onConfirm();
            }}
            className={buttonVariants({ variant: 'destructive' })}
          >
            {confirm}
          </button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
