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
  hint: 'text-sm text-muted-foreground',
  error: 'text-sm font-medium text-destructive',
  control:
    'block min-h-11 w-full max-w-xl rounded-md border border-input bg-card px-3 py-2 text-base text-foreground placeholder:text-muted-foreground focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring aria-invalid:border-destructive aria-invalid:ring-1 aria-invalid:ring-destructive sm:text-sm',
  textarea: 'min-h-24',
  file: 'block w-full max-w-xl text-sm file:mr-3 file:min-h-11 file:rounded-md file:border file:border-input file:bg-secondary file:px-3 file:text-secondary-foreground',
  /** Onay kutusu / radyo ve etiketi yan yana. */
  choice: 'flex min-h-11 items-start gap-3 py-1',
  choiceInput: 'mt-0.5 size-5 shrink-0 accent-primary',
  choiceLabel: 'text-sm leading-6',
  fieldset: 'mb-4 min-w-0 rounded-lg border p-4',
  legend: 'px-1 text-sm font-semibold',
} as const;

export function FieldHint({ className, ...props }: ComponentProps<'p'>) {
  return <p className={cn(fieldClasses.hint, className)} {...props} />;
}

export function FieldError({ className, ...props }: ComponentProps<'p'>) {
  return <p className={cn(fieldClasses.error, className)} {...props} />;
}
