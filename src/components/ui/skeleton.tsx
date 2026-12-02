import type { ComponentProps } from 'react';

import { cn } from '@/lib/utils';

/**
 * İskelet (shadcn/ui `Skeleton`; koro-design `Iskelet`; WEB-093): içerik gelene kadar kartın/tablonun biçimini tutar;
 * sayfa ölçeğinde dönen tekerlek kullanılmaz (`Spinner` yalnız düğme içinde). Bloklar süstür (`aria-hidden`); yüklenen
 * bölümün kabı `aria-busy="true"` ve ekran okuyucu için tek bir "Yükleniyor" metni taşır. "Hareketi azalt" açıkken
 * nabız durur.
 */
export function Skeleton({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      data-slot="skeleton"
      aria-hidden="true"
      className={cn('animate-pulse rounded-md bg-muted motion-reduce:animate-none', className)}
      {...props}
    />
  );
}
