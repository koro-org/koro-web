'use client';

import type { ReactNode } from 'react';

import {
  Sheet,
  SheetBody,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';

/**
 * Panelin sağ yan paneli (koro-design panel `p1-yan`, 440 px; `ui/Sheet` üstünde; WEB-114): başlıkta kapat (Sheet'in
 * kendi düğmesi), gövde kayar, eylemler altta sabit (Vazgeç birincilden önce, ilk odak Vazgeç/Kapat: çağıran
 * `autoFocus` verir). Esc kapatır, odak açan düğmeye döner (Radix). İçerik `<body>`'ye taşınır; form `ClientForm`.
 */
export function YanPanel({
  open,
  onOpenChange,
  trigger,
  title,
  description,
  children,
  footer,
}: {
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** `SheetTrigger asChild` içine giren düğme (yoksa panel denetimli açılır). */
  trigger?: ReactNode;
  title: ReactNode;
  description?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <Sheet {...(open !== undefined ? { open } : {})} {...(onOpenChange ? { onOpenChange } : {})}>
      {trigger}
      <SheetContent
        className="gap-0 sm:max-w-110"
        data-density="panel"
        {...(description ? {} : { 'aria-describedby': undefined })}
      >
        <SheetHeader className="border-b px-6 pt-6 pb-4">
          <SheetTitle className="panel-baslik-2">{title}</SheetTitle>
          {description ? (
            <SheetDescription className="panel-govde-kucuk">{description}</SheetDescription>
          ) : null}
        </SheetHeader>
        <SheetBody className="flex flex-1 flex-col gap-4 py-5">{children}</SheetBody>
        {footer ? <SheetFooter className="gap-3 px-6">{footer}</SheetFooter> : null}
      </SheetContent>
    </Sheet>
  );
}
