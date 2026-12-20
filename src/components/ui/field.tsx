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
  /**
   * Seçenek grubunda (radyo / onay kutusu) seçeneklerin üstündeki hata metni: `error`'un `m-0`'ı burada metni
   * ilk seçeneğe yapıştırıyordu (WEB-144); yalnız grup içinde 8 px alt boşluk, öteki alanların hatası değişmez.
   */
  groupError: 'mb-2',
  /** koro-design `FormAlani`: 52 px (panelde 36, 1024 px altında 44), 14 px köşe, 1,5 px kontrol çizgisi; hatada 2 px kırmızı kenar. */
  control:
    'block min-h-13 w-full max-w-xl rounded-md border-[1.5px] border-input bg-card px-4 py-2 text-base text-foreground placeholder:text-muted-foreground focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-60 aria-invalid:border-2 aria-invalid:border-destructive panel:min-h-9 panel:max-lg:min-h-11 panel:px-3 panel:py-1.5 panel:text-sm',
  textarea: 'min-h-28 py-3 leading-normal',
  file: 'block w-full max-w-xl text-sm file:mr-3 file:min-h-11 file:rounded-full file:border-0 file:bg-secondary file:px-4 file:font-semibold file:text-secondary-foreground',
  /**
   * Onay kutusu / radyo ve etiketi yan yana (`secim-kutusu`, globals.css): sitede 22 px kutu, panelde 32 px ve 36 px
   * satır; panelin 1024 px altında kutu ve satır 44 px (koro-design panel.css `koro-secim`). Etiketin ilk satırı kutunun
   * ortasına düşer, uzun etiket ve açıklama altına sarar.
   */
  choice:
    'group/secim flex min-h-11 items-start gap-3 py-1 panel:min-h-9 panel:gap-2 panel:py-0.5 panel:max-lg:min-h-11 panel:max-lg:py-0',
  /** Alt alta seçenek satırı: panelde kutular 32/44 px olduğundan satırlar arasına 8 px (WEB-142). */
  choiceStack: 'panel:[&+&]:mt-2',
  choiceInput:
    'secim-kutusu mt-0.5 panel:mt-0 panel:[--secim-boy:32px] panel:max-lg:[--secim-boy:44px]',
  /** Devre dışı seçenekte etiket de kutu gibi soluk (`secim-kutusu` `:disabled` 0,6; WEB-144). */
  choiceLabel:
    'text-sm leading-6 group-has-disabled/secim:cursor-not-allowed group-has-disabled/secim:opacity-60 panel:py-1 panel:max-lg:py-2.5',
  fieldset: 'mb-4 min-w-0 rounded-lg border p-4 panel:border-0 panel:p-0',
  /** Çip grubunun başlığı (çerçevesiz; yanında "N seçili"). */
  chipLegend: 'mb-2 flex items-baseline gap-2 p-0 text-sm font-semibold',
  legend: 'px-1 text-sm font-semibold panel:mb-2 panel:px-0',
} as const;

export function FieldHint({ className, ...props }: ComponentProps<'p'>) {
  return <p className={cn(fieldClasses.hint, className)} {...props} />;
}

export function FieldError({ className, ...props }: ComponentProps<'p'>) {
  return <p className={cn(fieldClasses.error, className)} {...props} />;
}
