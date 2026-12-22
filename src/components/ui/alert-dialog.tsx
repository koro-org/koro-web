'use client';

import * as AlertDialogPrimitive from '@radix-ui/react-alert-dialog';
import type { VariantProps } from 'class-variance-authority';
import type { ComponentProps } from 'react';

import { ensureStyleNonce } from '@/lib/security/style-nonce';
import { cn } from '@/lib/utils';

import { buttonVariants } from './button';
import { useDensity } from './density';
import { overlayClassName } from './dialog';
import { OpenerFocus, useCloseAutoFocus } from './opener-focus';

ensureStyleNonce();

/**
 * Onay penceresi (shadcn/ui `AlertDialog`, Radix; koro-design `OnayPenceresi`; WEB-093). Yalnız **geri alınamaz**
 * eylemden önce: geri alınabilen işlem pencere açmaz, yapılır ve "Geri al" bildirimi (`toast`) gösterir.
 *
 * - Başlık somut bir sorudur ("Kaydın iptal edilsin mi?"); açıklama ne olacağını ve kimi etkilediğini tek cümlede söyler.
 * - Düğmeler ne olacağını söyler: "Kaydımı iptal et" / "Kaydım kalsın". "Evet/Hayır", "Tamam/İptal" yok.
 * - Yıkıcı eylem `AlertDialogAction variant="destructive"`. Odak açılışta vazgeçme düğmesindedir (Radix), Esc vazgeçer.
 * - `role="alertdialog"`, başlık ve açıklama bağlı. Dış tıklama pencereyi kapatmaz.
 * - Kapanınca odak tetikleyiciye, yoksa pencereyi açan öğeye döner (`opener-focus.tsx`, WEB-219).
 * - Para adımlarının açık onay kutusu kuralı (`finance-architecture.test.ts`) bu pencereyle kalkmaz.
 */
export function AlertDialog(props: ComponentProps<typeof AlertDialogPrimitive.Root>) {
  return (
    <OpenerFocus open={props.open}>
      <AlertDialogPrimitive.Root data-slot="alert-dialog" {...props} />
    </OpenerFocus>
  );
}

export function AlertDialogTrigger(props: ComponentProps<typeof AlertDialogPrimitive.Trigger>) {
  return <AlertDialogPrimitive.Trigger data-slot="alert-dialog-trigger" {...props} />;
}

export function AlertDialogPortal(props: ComponentProps<typeof AlertDialogPrimitive.Portal>) {
  return <AlertDialogPrimitive.Portal data-slot="alert-dialog-portal" {...props} />;
}

export function AlertDialogOverlay({
  className,
  ...props
}: ComponentProps<typeof AlertDialogPrimitive.Overlay>) {
  return (
    <AlertDialogPrimitive.Overlay
      data-slot="alert-dialog-overlay"
      className={cn(overlayClassName, className)}
      {...props}
    />
  );
}

export function AlertDialogContent({
  className,
  onCloseAutoFocus,
  ...props
}: ComponentProps<typeof AlertDialogPrimitive.Content>) {
  const density = useDensity();
  const closeAutoFocus = useCloseAutoFocus(onCloseAutoFocus);
  return (
    <AlertDialogPortal>
      <AlertDialogOverlay />
      <AlertDialogPrimitive.Content
        data-slot="alert-dialog-content"
        data-density={density}
        className={cn(
          'fixed top-1/2 left-1/2 z-50 grid max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 gap-4 overflow-y-auto rounded-koro-kart border bg-popover p-6 text-popover-foreground shadow-card animate-pop-in motion-reduce:animate-none',
          className,
        )}
        {...props}
        onCloseAutoFocus={closeAutoFocus}
      />
    </AlertDialogPortal>
  );
}

export function AlertDialogHeader({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      data-slot="alert-dialog-header"
      className={cn('flex flex-col gap-1.5 text-start', className)}
      {...props}
    />
  );
}

export function AlertDialogFooter({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      data-slot="alert-dialog-footer"
      className={cn('flex flex-col-reverse gap-2 sm:flex-row sm:justify-end', className)}
      {...props}
    />
  );
}

export function AlertDialogTitle({
  className,
  ...props
}: ComponentProps<typeof AlertDialogPrimitive.Title>) {
  return (
    <AlertDialogPrimitive.Title
      data-slot="alert-dialog-title"
      className={cn('my-0 text-xl leading-7 font-bold tracking-tight', className)}
      {...props}
    />
  );
}

export function AlertDialogDescription({
  className,
  ...props
}: ComponentProps<typeof AlertDialogPrimitive.Description>) {
  return (
    <AlertDialogPrimitive.Description
      data-slot="alert-dialog-description"
      className={cn('mb-0 text-sm text-muted-foreground', className)}
      {...props}
    />
  );
}

/** Onaylayan eylem; yıkıcıysa `variant="destructive"`. Eylem bitene kadar pencereyi açık tutmak için `onClick`'te `preventDefault`. */
export function AlertDialogAction({
  className,
  variant = 'default',
  ...props
}: ComponentProps<typeof AlertDialogPrimitive.Action> &
  Pick<VariantProps<typeof buttonVariants>, 'variant'>) {
  return (
    <AlertDialogPrimitive.Action
      data-slot="alert-dialog-action"
      className={cn(buttonVariants({ variant }), className)}
      {...props}
    />
  );
}

export function AlertDialogCancel({
  className,
  ...props
}: ComponentProps<typeof AlertDialogPrimitive.Cancel>) {
  return (
    <AlertDialogPrimitive.Cancel
      data-slot="alert-dialog-cancel"
      className={cn(buttonVariants({ variant: 'secondary' }), className)}
      {...props}
    />
  );
}
