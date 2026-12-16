import type { ComponentProps } from 'react';

import { cn } from '@/lib/utils';

/**
 * Form alanı görünümü (shadcn/ui `Input`/`Label`/`FormMessage` karşılığı, WEB-048). Davranış ve erişilebilirlik
 * sözleşmesi `components/forms/fields.tsx`'te (etiket, `aria-describedby`, `aria-invalid`); burada yalnız sınıflar.
 * Hatalı girdi `aria-invalid` ile kırmızı çerçeve alır; hata metni ayrıca yazılır (yalnız renk değil).
 */
export const fieldClasses = {
  /** Alanın kabı: etiket, ipucu, hata ve girdi alt alta. */
  root: 'mb-4 flex min-w-0 flex-col gap-1.5',
  label: 'text-sm font-medium',
  // `m-0`: taban `main p` alt boşluğu ipucunu/hatayı girdinin altına taşıyınca alanlar arası boşluğu büyütüyordu.
  hint: 'm-0 text-sm text-muted-foreground',
  error: 'm-0 text-sm font-medium text-destructive',
  /** koro-design `FormAlani`: 52 px (panelde 36 px), 14 px köşe, 1,5 px kontrol çizgisi; hatada 2 px kırmızı kenar. */
  control:
    'block min-h-13 w-full max-w-xl rounded-md border-[1.5px] border-input bg-card px-4 py-2 text-base text-foreground placeholder:text-muted-foreground focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-60 aria-invalid:border-2 aria-invalid:border-destructive panel:min-h-9 panel:px-3 panel:py-1.5 panel:text-sm',
  textarea: 'min-h-28 py-3 leading-normal',
  file: 'block w-full max-w-xl text-sm file:mr-3 file:min-h-11 file:rounded-full file:border-0 file:bg-secondary file:px-4 file:font-semibold file:text-secondary-foreground',
  /** Onay kutusu / radyo ve etiketi yan yana. */
  choice: 'flex min-h-11 items-start gap-3 py-1',
  choiceInput: 'mt-0.5 size-5.5 shrink-0 accent-primary',
  choiceLabel: 'text-sm leading-6',
  fieldset: 'mb-4 min-w-0 rounded-lg border p-4',
  /** Çip grubunun başlığı (çerçevesiz; yanında "N seçili"). */
  chipLegend: 'mb-2 flex items-baseline gap-2 p-0 text-sm font-semibold',
  legend: 'px-1 text-sm font-semibold',
} as const;

export function FieldHint({ className, ...props }: ComponentProps<'p'>) {
  return <p className={cn(fieldClasses.hint, className)} {...props} />;
}

export function FieldError({ className, ...props }: ComponentProps<'p'>) {
  return <p className={cn(fieldClasses.error, className)} {...props} />;
}
