'use client';

import * as SheetPrimitive from '@radix-ui/react-dialog';
import { cva, type VariantProps } from 'class-variance-authority';
import type { ComponentProps } from 'react';

import { ensureStyleNonce } from '@/lib/security/style-nonce';
import { cn } from '@/lib/utils';

import { useDensity } from './density';
import { OverlayCloseButton, overlayClassName } from './dialog';
import { OpenerFocus, useCloseAutoFocus } from './opener-focus';

ensureStyleNonce();

/**
 * Yan panel (shadcn/ui `Sheet`, Radix Dialog; WEB-093). Liste yerinde kalırken kaydın ayrıntısı ya da basit
 * oluşturma formu sağdan açılır (kuyruklar, `?secili=<id>`); mobilde alttan açılan panel için `side="bottom"`.
 *
 * - Başlık (`SheetTitle`) zorunlu. Karar düğmeleri `SheetFooter`'da, panelin altında sabit.
 * - Panel durumu adrese yazılacaksa yalnız kişisel olmayan kimlik (UUID); arama metni yazılmaz (gizlilik kuralı).
 * - Kapanınca odak tetikleyiciye, yoksa pencereyi açan öğeye döner (`opener-focus.tsx`, WEB-219).
 * - İçerik `<body>`'ye taşınır (`<main>` dışında); içindeki form `ClientForm` kalıbıdır.
 */
export function Sheet(props: ComponentProps<typeof SheetPrimitive.Root>) {
  return (
    <OpenerFocus open={props.open}>
      <SheetPrimitive.Root data-slot="sheet" {...props} />
    </OpenerFocus>
  );
}

export function SheetTrigger(props: ComponentProps<typeof SheetPrimitive.Trigger>) {
  return <SheetPrimitive.Trigger data-slot="sheet-trigger" {...props} />;
}

export function SheetClose(props: ComponentProps<typeof SheetPrimitive.Close>) {
  return <SheetPrimitive.Close data-slot="sheet-close" {...props} />;
}

export const sheetVariants = cva(
  'fixed z-50 flex flex-col gap-4 overflow-y-auto bg-popover text-popover-foreground shadow-card motion-reduce:animate-none',
  {
    variants: {
      side: {
        right:
          'inset-y-0 right-0 h-full w-[calc(100%-2.5rem)] border-l animate-slide-in-right sm:max-w-lg',
        left: 'inset-y-0 left-0 h-full w-[calc(100%-2.5rem)] border-r animate-slide-in-left sm:max-w-sm',
        bottom:
          'inset-x-0 bottom-0 max-h-[85dvh] rounded-t-koro-kart border-t animate-slide-in-bottom',
        top: 'inset-x-0 top-0 max-h-[85dvh] rounded-b-koro-kart border-b animate-slide-in-top',
      },
    },
    defaultVariants: { side: 'right' },
  },
);

export function SheetContent({
  className,
  children,
  side,
  showCloseButton = true,
  onCloseAutoFocus,
  ...props
}: ComponentProps<typeof SheetPrimitive.Content> &
  VariantProps<typeof sheetVariants> & { showCloseButton?: boolean }) {
  const density = useDensity();
  const closeAutoFocus = useCloseAutoFocus(onCloseAutoFocus);
  return (
    <SheetPrimitive.Portal>
      <SheetPrimitive.Overlay className={overlayClassName} />
      <SheetPrimitive.Content
        data-slot="sheet-content"
        data-density={density}
        className={cn(sheetVariants({ side }), className)}
        {...props}
        onCloseAutoFocus={closeAutoFocus}
      >
        {children}
        {showCloseButton ? <OverlayCloseButton /> : null}
      </SheetPrimitive.Content>
    </SheetPrimitive.Portal>
  );
}

export function SheetHeader({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      data-slot="sheet-header"
      className={cn('flex flex-col gap-1.5 p-6 pr-14 pb-0', className)}
      {...props}
    />
  );
}

/** Panelin altında sabit eylem satırı (olumlu solda, olumsuz sağda; kuyruk kararı kalıbı). */
export function SheetFooter({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      data-slot="sheet-footer"
      className={cn(
        'sticky bottom-0 mt-auto flex flex-wrap gap-2 border-t bg-popover p-4 sm:px-6',
        className,
      )}
      {...props}
    />
  );
}

/** Panel gövdesi: başlık ile alt eylem satırı arasındaki kaydırılan alan. */
export function SheetBody({ className, ...props }: ComponentProps<'div'>) {
  return <div data-slot="sheet-body" className={cn('min-w-0 px-6', className)} {...props} />;
}

export function SheetTitle({ className, ...props }: ComponentProps<typeof SheetPrimitive.Title>) {
  return (
    <SheetPrimitive.Title
      data-slot="sheet-title"
      className={cn('my-0 text-xl leading-7 font-bold tracking-tight', className)}
      {...props}
    />
  );
}

export function SheetDescription({
  className,
  ...props
}: ComponentProps<typeof SheetPrimitive.Description>) {
  return (
    <SheetPrimitive.Description
      data-slot="sheet-description"
      className={cn('mb-0 text-sm text-muted-foreground', className)}
      {...props}
    />
  );
}
