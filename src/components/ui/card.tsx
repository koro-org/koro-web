import type { ComponentProps } from 'react';

import { cn } from '@/lib/utils';

/** Kart kabı (shadcn/ui `Card`, sade): bölüm, liste satırının mobil kartı, özet kutusu. */
export function Card({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      className={cn(
        'rounded-lg border bg-card p-4 text-card-foreground shadow-xs sm:p-5',
        className,
      )}
      {...props}
    />
  );
}
