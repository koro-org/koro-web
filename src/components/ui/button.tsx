import { cva, type VariantProps } from 'class-variance-authority';
import type { ComponentProps } from 'react';

import { cn } from '@/lib/utils';

/**
 * Düğme görünümü (shadcn/ui `Button`, WEB-048; koro-design `Dugme`, WEB-093). Bağlantıyı düğme gibi göstermek için
 * `buttonVariants()` sınıfını `Link`'e ver; Radix tetikleyicisinde `<DialogTrigger asChild><Button …/></…>`.
 * Hap biçimli (`rounded-full`), etiket fiille başlar ("Kulübü ekle"). Birincil (`default`, mor) bir görünümde bir
 * tane; "Vazgeç" gibi düşük öncelikli seçenek `secondary`. Dokunma hedefi en az 44 px (`default` 48, `icon` 44);
 * `sm` (44; DS'nin 40'ı sitede 44'e çıkar, WEB-107) kart, tablo ve üst çubukta, `icon-sm` (36) satır sonu `⋯` menüsünde. Panel yoğunluğunda
 * (`data-density="panel"`; koro-design `koro-dugme--panel`) `default` ve `sm` 36 px, 16 px yan dolgu, 14 px yazı; simge
 * 32–36 px. Panelde 1024 px altında hepsi 44 px (dokunma hedefi, WEB-142). Yalnız simgeli düğmeye `aria-label`.
 * Meşgul durum `aria-disabled` ile (odak kaybolmasın diye `disabled` değil; mevcut form kalıbı).
 * 640 px altında etiket kutuya sığmazsa sarar (`max-w-full` + `whitespace-normal`; WEB-123): düğme yazısı 16/15 px
 * olduğundan (WEB-120) tek satıra zorlanan uzun etiket 360 px'de yatay taşıyordu. Yükseklik `min-h-*`, sarınca büyür;
 * geniş ekranda (tablo hücresi dahil) tek satır.
 */
export const buttonVariants = cva(
  'inline-flex shrink-0 items-center justify-center gap-2 max-w-full rounded-full text-center font-semibold whitespace-nowrap transition-colors max-sm:whitespace-normal focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:pointer-events-none disabled:opacity-60 aria-disabled:cursor-not-allowed aria-disabled:opacity-60 [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0',
  {
    variants: {
      variant: {
        default: 'bg-primary text-primary-foreground hover:bg-primary/90',
        destructive: 'bg-destructive text-destructive-foreground hover:bg-destructive/90',
        outline:
          'border-[1.5px] border-input bg-card text-foreground hover:bg-accent hover:text-accent-foreground',
        secondary: 'bg-secondary text-secondary-foreground hover:bg-accent',
        ghost: 'text-foreground hover:bg-accent hover:text-accent-foreground',
        link: 'h-auto px-0 text-primary underline underline-offset-2 hover:decoration-2',
      },
      size: {
        default:
          'min-h-12 px-6 py-2 text-base panel:min-h-11 panel:px-4 panel:py-1.5 panel:text-sm lg:panel:min-h-9',
        sm: 'min-h-11 px-4 py-1.5 text-[15px] panel:text-sm lg:panel:min-h-9',
        lg: 'min-h-13 px-7 py-2.5 text-base',
        icon: 'size-11 lg:panel:size-9',
        'icon-sm': 'size-9 panel:size-11 lg:panel:size-8',
      },
    },
    defaultVariants: { variant: 'default', size: 'default' },
  },
);

export type ButtonVariants = VariantProps<typeof buttonVariants>;

export function Button({
  className,
  variant,
  size,
  type = 'button',
  ...props
}: ComponentProps<'button'> & ButtonVariants) {
  return (
    <button type={type} className={cn(buttonVariants({ variant, size }), className)} {...props} />
  );
}
