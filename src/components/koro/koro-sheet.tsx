'use client';

import * as DialogPrimitive from '@radix-ui/react-dialog';
import { XIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { ComponentProps, ReactNode } from 'react';

import { OpenerFocus, useCloseAutoFocus } from '@/components/ui/opener-focus';
import { ensureStyleNonce } from '@/lib/security/style-nonce';
import { cn } from '@/lib/utils';

ensureStyleNonce();

/**
 * Site sheet'i (koro-design S1 `koro-sheet`, WEB-107; prototipte `<dialog>`): 640 px altında alttan açılan tam genişlik
 * panel (üst köşeler 24 px, tutamak), üstünde ortalı en çok 520 px pencere. Başlık (22 px) + Kapat (44 px), gövde,
 * isteğe bağlı yapışkan eylem satırı (`actions`; düğmeler eşit büyür). Radix Dialog: adlı (`title`), Esc kapatır, odak
 * içeride kalır ve kapanınca açan düğmeye döner; ilk odak çağıranın (`onOpenAutoFocus`; onayda Vazgeç). İçerik
 * `<body>`'ye taşınır (`<main>` dışı), yalnız istemcide açılınca çizilir (CSP; kaydırma kilidinin `<style>`'ı
 * nonce'lu). Panel kabuğunun yan paneli `components/ui` `Sheet`; geri alınamaz onay `AlertDialog`.
 *
 * ```tsx
 * <KoroSheet>
 *   <KoroSheetTrigger asChild><Button>Filtrele</Button></KoroSheetTrigger>
 *   <KoroSheetContent title="Filtreler" actions={<><Button variant="secondary">Temizle</Button><Button>Uygula</Button></>}>
 *     …
 *   </KoroSheetContent>
 * </KoroSheet>
 * ```
 */
export function KoroSheet(props: ComponentProps<typeof DialogPrimitive.Root>) {
  return (
    <OpenerFocus open={props.open}>
      <DialogPrimitive.Root data-slot="koro-sheet" {...props} />
    </OpenerFocus>
  );
}

export function KoroSheetTrigger(props: ComponentProps<typeof DialogPrimitive.Trigger>) {
  return <DialogPrimitive.Trigger data-slot="koro-sheet-trigger" {...props} />;
}

export function KoroSheetClose(props: ComponentProps<typeof DialogPrimitive.Close>) {
  return <DialogPrimitive.Close data-slot="koro-sheet-close" {...props} />;
}

export function KoroSheetContent({
  title,
  description,
  actions,
  children,
  className,
  onCloseAutoFocus,
  ...props
}: Omit<ComponentProps<typeof DialogPrimitive.Content>, 'title'> & {
  title: ReactNode;
  /** Başlığın altında kısa açıklama (`aria-describedby`); yoksa bağlanmaz. */
  description?: ReactNode;
  /** Yapışkan alt eylem satırı (birincil eylem son). */
  actions?: ReactNode;
}) {
  const t = useTranslations('ui');
  const closeAutoFocus = useCloseAutoFocus(onCloseAutoFocus);
  return (
    <DialogPrimitive.Portal>
      <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-perde animate-fade-in motion-reduce:animate-none" />
      <DialogPrimitive.Content
        data-slot="koro-sheet-content"
        {...(description ? {} : { 'aria-describedby': undefined })}
        className={cn(
          'fixed inset-x-0 bottom-0 z-50 flex max-h-[92vh] w-full flex-col overflow-auto rounded-t-koro-kart bg-card text-foreground shadow-katman animate-slide-in-bottom motion-reduce:animate-none',
          'sm:inset-x-auto sm:top-1/2 sm:bottom-auto sm:left-1/2 sm:max-w-130 sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-koro-kart sm:animate-pop-in',
          className,
        )}
        {...props}
        onCloseAutoFocus={closeAutoFocus}
      >
        <div
          aria-hidden="true"
          className="mx-auto mt-2 h-1.25 w-9 shrink-0 rounded-[3px] bg-input sm:hidden"
        />
        <div className="flex items-center justify-between gap-3 pt-3 pr-5 pb-2 pl-6 sm:pt-5">
          <DialogPrimitive.Title className="my-0 text-[22px] leading-7 font-bold tracking-[-0.015em]">
            {title}
          </DialogPrimitive.Title>
          <DialogPrimitive.Close
            aria-label={t('close')}
            className="inline-flex size-11 shrink-0 items-center justify-center rounded-full bg-muted text-foreground focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ring [&_svg]:size-5"
          >
            <XIcon aria-hidden="true" />
          </DialogPrimitive.Close>
        </div>
        {description ? (
          <DialogPrimitive.Description className="m-0 px-6 text-sm text-muted-foreground">
            {description}
          </DialogPrimitive.Description>
        ) : null}
        <div data-slot="koro-sheet-body" className="flex flex-col gap-4 px-6 pt-2 pb-6">
          {children}
        </div>
        {actions ? (
          <div
            data-slot="koro-sheet-actions"
            className="sticky bottom-0 mt-auto flex flex-wrap gap-3 border-t bg-card px-6 pt-4 pb-[calc(1rem+env(safe-area-inset-bottom))] *:flex-[1_1_auto]"
          >
            {actions}
          </div>
        ) : null}
      </DialogPrimitive.Content>
    </DialogPrimitive.Portal>
  );
}
