'use client';

import * as DialogPrimitive from '@radix-ui/react-dialog';
import { XIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { ComponentProps } from 'react';

import { ensureStyleNonce } from '@/lib/security/style-nonce';
import { cn } from '@/lib/utils';

import { buttonVariants } from './button';
import { useDensity } from './density';
import { OpenerFocus, useCloseAutoFocus } from './opener-focus';

ensureStyleNonce();

/**
 * Diyalog (shadcn/ui `Dialog`, Radix; WEB-093). Kısa bir iş için sayfanın üstünde açılır: basit oluşturma formu,
 * ayrıntı önizlemesi. Geri alınamaz eylemin onayı için `AlertDialog`, uzun içerik/kayıt ayrıntısı için `Sheet`.
 *
 * - Başlık (`DialogTitle`) zorunlu; açıklama yoksa `aria-describedby={undefined}` ver.
 * - İçerik `<body>`'ye taşınır (Portal): `<main>` dışındadır. Testte `page.getByRole('dialog')` ile ara.
 * - Kapanınca odak tetikleyiciye, yoksa pencereyi açan öğeye döner (`opener-focus.tsx`, WEB-219).
 * - İçindeki form da `ClientForm` kalıbıdır (mimari test; `<form>` yalnız orada).
 * - CSP: içerik yalnız açılınca istemcide çizilir; kaydırma kilidinin `<style>`'ı `ensureStyleNonce` ile nonce'lu.
 *
 * ```tsx
 * <Dialog>
 *   <DialogTrigger asChild><Button>Kulüp ekle</Button></DialogTrigger>
 *   <DialogContent>
 *     <DialogHeader><DialogTitle>Kulüp ekle</DialogTitle><DialogDescription>…</DialogDescription></DialogHeader>
 *     …
 *     <DialogFooter><DialogClose asChild><Button variant="secondary">Vazgeç</Button></DialogClose></DialogFooter>
 *   </DialogContent>
 * </Dialog>
 * ```
 */
export function Dialog(props: ComponentProps<typeof DialogPrimitive.Root>) {
  return (
    <OpenerFocus open={props.open}>
      <DialogPrimitive.Root data-slot="dialog" {...props} />
    </OpenerFocus>
  );
}

export function DialogTrigger(props: ComponentProps<typeof DialogPrimitive.Trigger>) {
  return <DialogPrimitive.Trigger data-slot="dialog-trigger" {...props} />;
}

export function DialogPortal(props: ComponentProps<typeof DialogPrimitive.Portal>) {
  return <DialogPrimitive.Portal data-slot="dialog-portal" {...props} />;
}

export function DialogClose(props: ComponentProps<typeof DialogPrimitive.Close>) {
  return <DialogPrimitive.Close data-slot="dialog-close" {...props} />;
}

/** Arka plan perdesi (diyalog ve yan panel ortak). */
export const overlayClassName =
  'fixed inset-0 z-50 bg-koro-gece/60 animate-fade-in motion-reduce:animate-none';

export function DialogOverlay({
  className,
  ...props
}: ComponentProps<typeof DialogPrimitive.Overlay>) {
  return (
    <DialogPrimitive.Overlay
      data-slot="dialog-overlay"
      className={cn(overlayClassName, className)}
      {...props}
    />
  );
}

/** Sağ üst köşedeki kapatma düğmesi (diyalog ve yan panel ortak; etiket çeviriden). */
export function OverlayCloseButton({ className }: { className?: string }) {
  const t = useTranslations('ui');
  return (
    <DialogPrimitive.Close
      className={cn(
        buttonVariants({ variant: 'ghost', size: 'icon-sm' }),
        'absolute top-3 right-3',
        className,
      )}
      aria-label={t('close')}
    >
      <XIcon aria-hidden="true" />
    </DialogPrimitive.Close>
  );
}

export function DialogContent({
  className,
  children,
  showCloseButton = true,
  onCloseAutoFocus,
  ...props
}: ComponentProps<typeof DialogPrimitive.Content> & { showCloseButton?: boolean }) {
  const density = useDensity();
  const closeAutoFocus = useCloseAutoFocus(onCloseAutoFocus);
  return (
    <DialogPortal>
      <DialogOverlay />
      <DialogPrimitive.Content
        data-slot="dialog-content"
        data-density={density}
        className={cn(
          'fixed top-1/2 left-1/2 z-50 grid max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-lg -translate-x-1/2 -translate-y-1/2 gap-4 overflow-y-auto rounded-koro-kart border bg-popover p-6 text-popover-foreground shadow-card animate-pop-in motion-reduce:animate-none',
          className,
        )}
        {...props}
        onCloseAutoFocus={closeAutoFocus}
      >
        {children}
        {showCloseButton ? <OverlayCloseButton /> : null}
      </DialogPrimitive.Content>
    </DialogPortal>
  );
}

export function DialogHeader({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      data-slot="dialog-header"
      className={cn('flex flex-col gap-1.5 pr-10 text-start', className)}
      {...props}
    />
  );
}

export function DialogFooter({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      data-slot="dialog-footer"
      className={cn('flex flex-col-reverse gap-2 sm:flex-row sm:justify-end', className)}
      {...props}
    />
  );
}

export function DialogTitle({ className, ...props }: ComponentProps<typeof DialogPrimitive.Title>) {
  return (
    <DialogPrimitive.Title
      data-slot="dialog-title"
      className={cn('my-0 text-xl leading-7 font-bold tracking-tight', className)}
      {...props}
    />
  );
}

export function DialogDescription({
  className,
  ...props
}: ComponentProps<typeof DialogPrimitive.Description>) {
  return (
    <DialogPrimitive.Description
      data-slot="dialog-description"
      className={cn('mb-0 text-sm text-muted-foreground', className)}
      {...props}
    />
  );
}
