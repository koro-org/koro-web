import type { ComponentProps } from 'react';

import { cn } from '@/lib/utils';

import { fieldClasses } from './field';

/**
 * Metin girdisi (shadcn/ui `Input`; WEB-093). Görünüm `fieldClasses.control`. Form alanında etiket, ipucu, hata
 * bağları için `components/forms` (`TextField`); bu yalın girdi form dışı arama/filtre kutuları içindir. Kişisel veri
 * aranıyorsa değer adrese yazılmaz (yalnız bileşen belleği).
 */
export function Input({ className, type = 'text', ...props }: ComponentProps<'input'>) {
  return (
    <input
      type={type}
      data-slot="input"
      className={cn(fieldClasses.control, className)}
      {...props}
    />
  );
}
